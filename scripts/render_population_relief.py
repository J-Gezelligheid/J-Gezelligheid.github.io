"""Render an orthographic population density relief from a count raster and a GeoJSON boundary.

Install numpy, Pillow, rasterio, shapely and pyproj in the rendering environment.
The raster must be a north-up WGS84 grid with estimated people per pixel.
The boundary must be a WGS84 feature collection for the area to display.
"""

import argparse
import json
import math
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image, ImageDraw, ImageFilter
from pyproj import Geod
from rasterio.mask import mask
from shapely.geometry import shape
from shapely.ops import unary_union


GOLDEN_PALETTE = np.array([
    (245, 230, 200),  # #F5E6C8
    (232, 184, 74),   # #E8B84A
    (212, 118, 44),   # #D4762C
    (184, 53, 43),    # #B8352B
    (139, 0, 0),     # #8B0000
], dtype=float)


def extract_density(raster, boundary):
    features = json.loads(boundary.read_text(encoding="utf-8"))["features"]
    geometry = unary_union([shape(feature["geometry"]) for feature in features])
    if geometry.is_empty or not geometry.is_valid:
        raise ValueError("A valid, nonempty boundary is required.")
    with rasterio.open(raster) as dataset:
        if dataset.crs is None or dataset.crs.to_epsg() != 4326:
            raise ValueError("The count raster must use WGS84 (EPSG:4326).")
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
    color_positions = np.arcsinh(13 * relative) / np.arcsinh(13)
    heights = 0.14 + 25 * (np.arcsinh(4 * relative) / np.arcsinh(4)) ** 1.4
    colors = np.column_stack([
        np.interp(color_positions, np.linspace(0, 1, len(GOLDEN_PALETTE)), channel)
        for channel in GOLDEN_PALETTE.T
    ])

    bearing = math.radians(29)
    tilt = math.radians(33)
    cos_b, sin_b = math.cos(bearing), math.sin(bearing)
    sin_t, cos_t = math.sin(tilt), math.cos(tilt)
    east, south = cols * cell_width, rows * cell_height

    def project(e, s, h=0):
        return e * cos_b - s * sin_b, (e * sin_b + s * cos_b) * sin_t - h * cos_t

    x0, y0 = project(east, south)
    _, ymax = project(east + cell_width, south + cell_height)
    left, right = float((x0 - cell_height * sin_b).min()), float((x0 + cell_width * cos_b).max())
    top, bottom = float((y0 - heights * cos_t).min()), float(ymax.max())
    sample = 2
    frame_width, frame_height = width * sample, height * sample
    scale = min(frame_width * 0.92 / (right - left), frame_height * 0.88 / (bottom - top))
    offset_x = (frame_width - (right + left) * scale) / 2
    offset_y = (frame_height - (top + bottom) * scale) / 2

    def pixel(e, s, h=0):
        x, y = project(e, s, h)
        return x * scale + offset_x, y * scale + offset_y

    shadow_mask = Image.new("L", (frame_width, frame_height))
    shadow_draw = ImageDraw.Draw(shadow_mask)
    for x, y, z in zip(east, south, heights):
        corners = [
            pixel(e, s)
            for e, s in ((x, y), (x + cell_width, y), (x + cell_width, y + cell_height), (x, y + cell_height))
        ]
        shadow_draw.polygon([(a + (1 + z * .20) * scale, b + (.2 + z * .05) * scale) for a, b in corners], fill=74)
    shadow_mask = shadow_mask.filter(ImageFilter.GaussianBlur(max(2, scale * 1.05)))
    image = Image.new("RGBA", (frame_width, frame_height), (94, 60, 41, 0))
    image.putalpha(shadow_mask)
    draw = ImageDraw.Draw(image)

    def shade(color, factor):
        return tuple(int(value) for value in np.clip(color * np.array(factor), 0, 255)) + (255,)

    # East and south are the visible vertical faces. Paint from back to front.
    for i in np.argsort(ymax, kind="stable"):
        x, y, z = east[i], south[i], heights[i]
        footprint = ((x, y), (x + cell_width, y), (x + cell_width, y + cell_height), (x, y + cell_height))
        a, b, c, d = [pixel(e, s, z) for e, s in footprint]
        _, base_b, base_c, base_d = [pixel(e, s) for e, s in footprint]
        color = colors[i]
        draw.polygon([b, c, base_c, base_b], fill=shade(color, (.66, .60, .59)))
        draw.polygon([d, c, base_c, base_d], fill=shade(color, (.88, .80, .72)))
        draw.polygon([a, b, c, d], fill=shade(color, (1, 1, 1)))
    return image.resize((width, height), Image.Resampling.LANCZOS), len(values), peak


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--population", type=Path, required=True)
    parser.add_argument("--boundary", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--width", type=int, default=1600)
    parser.add_argument("--height", type=int, default=1200)
    args = parser.parse_args()
    density, dx, dy = extract_density(args.population, args.boundary)
    image, cells, peak = render(density, dx, dy, args.width, args.height)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    options = {"quality": 90, "method": 6} if args.output.suffix.lower() == ".webp" else {}
    image.save(args.output, **options)
    print(f"{cells:,} populated cells. Display cap (99.8th percentile): {peak:,.0f} people/km².")


if __name__ == "__main__":
    main()
