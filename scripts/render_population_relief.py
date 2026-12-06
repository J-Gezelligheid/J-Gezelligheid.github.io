"""Render an orthographic population density relief from a count raster and a GeoJSON boundary.

Install numpy, Pillow, rasterio, shapely and pyproj in the rendering environment.
The raster must be a north-up WGS84 grid with estimated people per pixel.
For an already clipped raster, omit the boundary. Otherwise supply a WGS84 GeoJSON feature collection.
"""

import argparse
import json
import math
from pathlib import Path
from xml.sax.saxutils import escape

import numpy as np
import rasterio
from PIL import Image, ImageColor, ImageDraw, ImageFilter
from pyproj import Geod
from rasterio.mask import mask
from shapely.geometry import shape
from shapely.ops import unary_union


# Keep most of the city pale, reserving rose and plum for the tallest clusters.
PALETTE = (
    (0.00, "#f8eee8"),
    (0.11, "#eee0dc"),
    (0.25, "#e8d4d4"),
    (0.44, "#d99eae"),
    (0.65, "#b95171"),
    (0.83, "#763253"),
    (1.00, "#281626"),
)
BACKGROUND = "#fbf5ef"


def extract_density(raster, boundary=None):
    with rasterio.open(raster) as dataset:
        if dataset.crs is None or dataset.crs.to_epsg() != 4326:
            raise ValueError("The count raster must use WGS84 (EPSG:4326).")
        if boundary is None:
            counts, transform = dataset.read(1, masked=True), dataset.transform
        else:
            features = json.loads(boundary.read_text(encoding="utf-8"))["features"]
            geometry = unary_union([shape(feature["geometry"]) for feature in features])
            if geometry.is_empty or not geometry.is_valid:
                raise ValueError("A valid, nonempty boundary is required.")
            counts, transform = mask(dataset, [geometry], crop=True, filled=False, indexes=1)
    dx, dy = transform.a, -transform.e
    if dx <= 0 or dy <= 0 or transform.b or transform.d:
        raise ValueError("The raster must be north-up with square or rectangular cells.")

    geod = Geod(ellps="WGS84")
    latitudes = transform.f - (np.arange(counts.shape[0]) + 0.5) * dy
    # Cells in each latitude row have the same area on the reference ellipsoid.
    areas = []
    for lat in latitudes:
        south, north = lat - dy / 2, lat + dy / 2
        area, _ = geod.polygon_area_perimeter([0, dx, dx, 0], [south, south, north, north])
        areas.append(abs(area) / 1_000_000)
    lon_scale = geod.inv(0, float(latitudes.mean()), dx, float(latitudes.mean()))[2] / 1000
    lat_mid = float(latitudes.mean())
    lat_scale = geod.inv(0, lat_mid - dy / 2, 0, lat_mid + dy / 2)[2] / 1000
    density = counts.astype(float).filled(np.nan) / np.array(areas)[:, None]
    return density, lon_scale, lat_scale


def render(density, cell_width, cell_height, width, height):
    valid = np.isfinite(density) & (density > 0)
    rows, cols = np.where(valid)
    if not len(rows):
        raise ValueError("The selected area contains no populated cells.")
    values = density[valid]
    peak = float(np.quantile(values, 0.998))
    relative = np.clip(values / peak, 0, 1)
    heights = 0.026 + 14 * relative ** 0.86
    stops, swatches = zip(*PALETTE)
    palette = np.array([ImageColor.getrgb(swatch) for swatch in swatches])
    colors = np.column_stack([np.interp(relative, stops, channel) for channel in palette.T])
    # Subtle contrast on the sides keeps the low relief readable without a dark base.
    light_face = np.clip(colors - np.array([10, 14, 13]), 0, 255)
    dark_face = np.clip(colors - np.array([23, 29, 21]), 0, 255)

    bearing = math.radians(16)
    tilt = math.radians(38)
    cos_b, sin_b = math.cos(bearing), math.sin(bearing)
    sin_t, cos_t = math.sin(tilt), math.cos(tilt)
    east, south = cols * cell_width, rows * cell_height

    def project(e, s, h=0):
        return e * cos_b - s * sin_b, (e * sin_b + s * cos_b) * sin_t - h * cos_t

    x, ground_y = project(east, south)
    east_x, east_y = cell_width * cos_b, cell_width * sin_b * sin_t
    south_x, south_y = -cell_height * sin_b, cell_height * cos_b * sin_t
    left, right = (x + south_x).min(), (x + east_x).max()
    top, bottom = (ground_y - heights * cos_t).min(), (ground_y + east_y + south_y).max()
    sample = 2
    frame_width, frame_height = width * sample, height * sample
    scale = float(min(frame_width * 0.94 / (right - left), frame_height * 0.75 / (bottom - top)))
    x = x * scale + (frame_width - (right + left) * scale) / 2
    ground_y = ground_y * scale + (frame_height * 1.12 - (top + bottom) * scale) / 2
    top_y = ground_y - heights * cos_t * scale
    east_x, east_y, south_x, south_y = (component * scale for component in (east_x, east_y, south_x, south_y))

    shadow_mask = Image.new("L", (frame_width, frame_height))
    shadow_draw = ImageDraw.Draw(shadow_mask)
    # Project the shadows of the peaks to the lower right and diffuse their edges.
    for i in np.flatnonzero(relative > 0.32):
        start_x, start_y = x[i], ground_y[i]
        length = heights[i] * scale * 0.42
        shadow_draw.line(
            (start_x, start_y, start_x + length, start_y + length * 0.57),
            fill=68,
            width=max(1, int(east_x - south_x)),
        )
    shadow_mask = shadow_mask.filter(ImageFilter.GaussianBlur(scale * 0.33))
    image = Image.new("RGB", (frame_width, frame_height), BACKGROUND)
    image.paste("#8c697d", (0, 0, frame_width, frame_height), shadow_mask)
    draw = ImageDraw.Draw(image)

    # East and south are the visible vertical faces. Paint from back to front.
    order = np.argsort(ground_y, kind="stable")
    tops, east_faces, south_faces = (array.astype("uint8").tolist() for array in (colors, dark_face, light_face))
    for i in order:
        u, v, base = x[i], top_y[i], ground_y[i]
        a = (u, v)
        b = (u + east_x, v + east_y)
        c = (u + east_x + south_x, v + east_y + south_y)
        d = (u + south_x, v + south_y)
        if base - v >= 0.8:
            base_c = (c[0], base + east_y + south_y)
            draw.polygon((b, c, base_c, (b[0], base + east_y)), fill=tuple(east_faces[i]))
            draw.polygon((d, c, base_c, (d[0], base + south_y)), fill=tuple(south_faces[i]))
        draw.polygon((a, b, c, d), fill=tuple(tops[i]))
    return image.resize((width, height), Image.Resampling.LANCZOS), len(values), peak


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--population", type=Path, required=True)
    parser.add_argument("--boundary", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--credits", type=Path, help="Plain-text attribution to embed in a WebP.")
    parser.add_argument("--width", type=int, default=1800)
    parser.add_argument("--height", type=int, default=1200)
    args = parser.parse_args()
    density, dx, dy = extract_density(args.population, args.boundary)
    image, cells, peak = render(density, dx, dy, args.width, args.height)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    options = {"quality": 90, "method": 6} if args.output.suffix.lower() == ".webp" else {}
    if args.credits:
        if args.output.suffix.lower() != ".webp":
            parser.error("--credits requires WebP output.")
        credits = escape(args.credits.read_text(encoding="utf-8").strip())
        options["xmp"] = (
            '<x:xmpmeta xmlns:x="adobe:ns:meta/">'
            '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
            '<rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/">'
            f'<dc:description><rdf:Alt><rdf:li xml:lang="x-default">{credits}</rdf:li></rdf:Alt>'
            '</dc:description></rdf:Description></rdf:RDF></x:xmpmeta>'
        ).encode("utf-8")
    image.save(args.output, **options)
    print(f"{cells:,} populated cells. Display cap (99.8th percentile): {peak:,.0f} people/km^2.")


if __name__ == "__main__":
    main()
