"""Find wind-damaged forest by comparing a clear Sentinel-2 scene before and after a storm.

Fallen and broken trees lower the vegetation index (NDVI), so forest pixels
whose NDVI drops by more than the threshold are marked as damaged. The default
threshold was tuned on the Leiria zone against Copernicus EMSN233 and then
checked on Marinha Grande.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import geopandas as gpd
import numpy as np
import rasterio
from pystac_client import Client
from rasterio.enums import Resampling
from rasterio.features import rasterize, shapes, sieve
from rasterio.merge import merge
from shapely.geometry import box, shape

from zones import LAYERS_DIR, ZONES, write_layer

STAC_URL = "https://earth-search.aws.element84.com/v1"
CRS = "EPSG:32629"
CLEAR = [4, 5]  # Sentinel-2 scene classes: vegetation, bare soil
FOREST_NDVI = 0.5
MIN_PIXELS = 10  # 0.1 ha at 10 m


def scene_bands(date: str, bounds: tuple[float, ...], lonlat: tuple[float, ...]) -> dict[str, np.ndarray]:
    items = Client.open(STAC_URL).search(collections=["sentinel-2-l2a"], bbox=lonlat, datetime=date).items()
    tiles = {}
    for item in sorted(items, key=lambda i: i.properties["eo:cloud_cover"], reverse=True):
        tiles[item.properties["grid:code"]] = item
    if not tiles:
        raise SystemExit(f"No Sentinel-2 scene on {date}")

    bands = {}
    for name in ["red", "nir", "scl"]:
        sources = [rasterio.open(item.assets[name].href) for item in tiles.values()]
        array, transform = merge(sources, bounds=bounds, res=10, nodata=0, resampling=Resampling.nearest)
        bands[name] = array[0].astype("float32")
    bands["transform"] = transform
    return bands


def ndvi(bands: dict[str, np.ndarray]) -> np.ndarray:
    return (bands["nir"] - bands["red"]) / (bands["nir"] + bands["red"] + 1e-6)


def detect(pre: dict, post: dict, threshold: float) -> tuple[np.ndarray, np.ndarray]:
    before, after = ndvi(pre), ndvi(post)
    valid = np.isin(pre["scl"], CLEAR) & np.isin(post["scl"], CLEAR)
    damaged = valid & (before > FOREST_NDVI) & (before - after > threshold)
    return sieve(damaged.astype("uint8"), MIN_PIXELS).astype(bool), valid


def to_polygons(mask: np.ndarray, transform) -> gpd.GeoDataFrame:
    polygons = [shape(geom) for geom, _ in shapes(mask.astype("uint8"), mask=mask, transform=transform)]
    gdf = gpd.GeoDataFrame(geometry=polygons, crs=CRS).simplify(5).to_frame("geometry")
    gdf["area_ha"] = (gdf.area / 1e4).round(2)
    return gdf


def evaluate(mask: np.ndarray, valid: np.ndarray, transform, folder: Path, bounds) -> dict[str, float]:
    """Pixel precision and recall against EMSN233, inside its forest extent."""
    gdb = next(folder.glob("*.gdb"))
    truth = gpd.read_file(folder / "VectorPackage" / "P01_DGWFA_Damaged_Areas.shp", bbox=bounds)
    forest = gpd.read_file(gdb, layer="Forest_Extent", bbox=bounds)
    truth_mask = rasterize(((g, 1) for g in truth.geometry), out_shape=mask.shape, transform=transform).astype(bool)
    forest_mask = rasterize(((g, 1) for g in forest.geometry), out_shape=mask.shape, transform=transform).astype(bool)

    inside = valid & forest_mask
    predicted, actual = mask[inside], truth_mask[inside]
    tp = int((predicted & actual).sum())
    precision = tp / max(int(predicted.sum()), 1)
    recall = tp / max(int(actual.sum()), 1)
    return {
        "precision": round(precision, 3),
        "recall": round(recall, 3),
        "f1": round(2 * precision * recall / max(precision + recall, 1e-9), 3),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("zone", choices=ZONES)
    parser.add_argument("--pre", default="2025-12-29", help="clear scene before the storm")
    parser.add_argument("--post", default="2026-02-22", help="clear scene after the storm")
    parser.add_argument("--threshold", type=float, default=0.15)
    parser.add_argument("--evaluate", type=Path, help="extracted GDB_EMSN233 folder")
    args = parser.parse_args()

    lonlat = ZONES[args.zone]
    bounds = tuple(gpd.GeoSeries([box(*lonlat)], crs=4326).to_crs(CRS).total_bounds)
    pre = scene_bands(args.pre, bounds, lonlat)
    post = scene_bands(args.post, bounds, lonlat)
    mask, valid = detect(pre, post, args.threshold)

    polygons = to_polygons(mask, pre["transform"])
    print(args.zone, f"{polygons.area_ha.sum():.0f} ha damaged:", write_layer(polygons, args.zone, "detected-damage"))

    if args.evaluate:
        scores = evaluate(mask, valid, pre["transform"], args.evaluate, bounds)
        out = LAYERS_DIR / args.zone / "detection-metrics.json"
        out.write_text(json.dumps({"pre": args.pre, "post": args.post, "threshold": args.threshold, **scores}) + "\n")
        print(args.zone, scores)


if __name__ == "__main__":
    main()
