"""Prepare the Shanghai relief and gravity-model nodes from a clipped WorldPop count raster."""

import argparse
import json
from pathlib import Path

import numpy as np
import rasterio
from pyproj import Geod

# Preserve the input's north-up orientation. Distances on the display grid use
# the east-west scale at the middle latitude and the local meridional scale.
BLOCK = 3
NODE_COUNT = 32
MIN_SPACING_KM = 11


def aggregate(source):
    with rasterio.open(source) as dataset:
        transform = dataset.transform
        if dataset.crs.to_epsg() != 4326 or not transform.is_rectilinear or transform.e >= 0:
            raise ValueError("Expected a north-up WGS84 population-count GeoTIFF.")
        counts = dataset.read(1, masked=True).astype("float64").filled(0)
        if not np.isfinite(counts).all() or counts.min() < 0 or counts.sum() <= 0:
            raise ValueError("A nonempty raster of finite, nonnegative counts is required.")
        mid_lat = (dataset.bounds.top + dataset.bounds.bottom) / 2

    geod = Geod(ellps="WGS84")
    dlon, dlat = transform.a * BLOCK, -transform.e * BLOCK
    dx = geod.inv(0, mid_lat, dlon, mid_lat)[2] / 1000
    dy = geod.inv(0, mid_lat, 0, mid_lat + dlat)[2] / 1000
    padded = np.pad(counts, [(0, -n % BLOCK) for n in counts.shape])
    rows, cols = (n // BLOCK for n in padded.shape)
    mass = padded.reshape(rows, BLOCK, cols, BLOCK).sum(axis=(1, 3))
    np.testing.assert_allclose(mass.sum(), counts.sum())

    area = []
    for row in range(rows):
        north = transform.f - row * dlat
        south = north - dlat
        square_m, _ = geod.polygon_area_perimeter([0, dlon, dlon, 0], [south, south, north, north])
        area.append(abs(square_m) / 1e6)
    density = mass / np.array(area)[:, None]
    return mass, density, dx, dy


def centers(mass, dx, dy):
    """Find separated local population peaks, then assign every cell to its closest peak."""
    # The score is population within a roughly 5 km wide box.
    rx, ry = round(2.5 / dx), round(2.5 / dy)
    padded = np.pad(mass, ((ry + 1, ry), (rx + 1, rx)))
    integral = padded.cumsum(axis=0).cumsum(axis=1)
    h, w = 2 * ry + 1, 2 * rx + 1
    score = integral[h:, w:] - integral[h:, :-w] - integral[:-h, w:] + integral[:-h, :-w]
    score[mass <= 0] = 0
    y, x = np.indices(mass.shape)
    distance = np.full(mass.shape, np.inf)
    group = np.zeros(mass.shape, dtype=int)
    hubs = []
    for index in range(NODE_COUNT):
        row, col = np.unravel_index(score.argmax(), score.shape)
        if score[row, col] <= 0:
            break
        hubs.append([int(col), int(row)])
        squared = ((x - col) * dx) ** 2 + ((y - row) * dy) ** 2
        score[squared < MIN_SPACING_KM ** 2] = 0
        group[squared < distance] = index
        distance = np.minimum(distance, squared)
    totals = np.bincount(group.ravel(), weights=mass.ravel())
    np.testing.assert_allclose(totals.sum(), mass.sum())
    return [[col, row, round(total)] for (col, row), total in zip(hubs, totals, strict=True)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("raster", type=Path)
    parser.add_argument("--output", type=Path, default=Path("assets/data/shanghai-gravity.json"))
    args = parser.parse_args()
    mass, density, dx, dy = aggregate(args.raster)
    hubs = centers(mass, dx, dy)
    cap = float(np.quantile(density[density > 0], 0.9995))
    # Reserve zero for unpopulated cells. Encoding the square root preserves
    # finer detail at low densities. The model always uses the original counts.
    levels = np.rint(254 * np.sqrt(np.minimum(1, density / cap))) + (density > 0)
    data = {
        "year": 2026, "cellKm": [round(dx, 6), round(dy, 6)],
        "densityCap": round(cap), "hubs": hubs, "grid": levels.astype(int).tolist(),
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{mass.sum():,.2f} estimated residents, {len(hubs)} hubs, {np.count_nonzero(levels):,} populated cells.")
    print(f"Grid {mass.shape}, {dx:.3f} x {dy:.3f} km; relief cap {cap:.0f} people/km^2.")


if __name__ == "__main__":
    main()
