"""Find wind-damaged forest by comparing Sentinel-2 before and after a storm.

Fallen and broken trees lower the vegetation and moisture indices. A classifier
trained on Copernicus EMSN233 in Leiria (see train.py) reads how those indices
change to find damaged forest, and a second one grades it as moderate or high,
like Copernicus does.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import geopandas as gpd
import joblib
import numpy as np
import pandas as pd
import rasterio
from pystac_client import Client
from rasterio.enums import Resampling
from rasterio.features import rasterize, shapes, sieve
from rasterio.merge import merge
from rasterio.vrt import WarpedVRT
from scipy.ndimage import uniform_filter
from shapely.geometry import box, shape

from zones import EVENT, LAYERS_DIR, ZONES, write_layer

STAC_URL = "https://earth-search.aws.element84.com/v1"
CRS = "EPSG:32629"
CLEAR = [4, 5]  # Sentinel-2 scene classes: vegetation, bare soil
BANDS = ["red", "nir", "rededge1", "swir16", "swir22"]
INDICES = {"ndvi": ("nir", "red"), "nbr": ("nir", "swir22"), "ndmi": ("nir", "swir16"), "ndre": ("nir", "rededge1")}
MODEL = Path(__file__).parent / "models" / "windthrow.joblib"
PRE_WINDOW = EVENT["pre"]
POST_CLOUD = 30  # % cloud above which a pass after the storm is skipped
DETECT_DAYS = 90  # later passes only follow clearing, so summer dryness isn't read as storm damage
CACHE = Path(__file__).parent / ".cache"
MIN_PIXELS = 10  # 0.1 ha at 10 m
CLEARED_DROP = 0.05  # NDVI and NBR loss beyond what intact forest lost over the same time
WORLDCOVER = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{tile}_Map.tif"
TREE_COVER = 10


def search(lonlat: tuple[float, ...], datetime: str) -> dict[str, list]:
    """Sentinel-2 items by day."""
    items = Client.open(STAC_URL).search(collections=["sentinel-2-l2a"], bbox=lonlat, datetime=datetime).items()
    days: dict[str, list] = {}
    for item in items:
        days.setdefault(item.datetime.date().isoformat(), []).append(item)
    return days


def load(items: list, bounds: tuple[float, ...]) -> dict[str, np.ndarray]:
    tiles = {}
    for item in sorted(items, key=lambda i: i.properties["eo:cloud_cover"], reverse=True):
        tiles[item.properties["grid:code"]] = item

    bands = {}
    for name in [*BANDS, "scl"]:
        sources = [rasterio.open(item.assets[name].href) for item in tiles.values()]
        array, transform = merge(sources, bounds=bounds, res=10, nodata=0, resampling=Resampling.nearest)
        bands[name] = array[0].astype("float32")
    bands["transform"] = transform
    return bands


def clear_passes(lonlat: tuple[float, ...], window: str) -> list[str]:
    days = search(lonlat, window)
    return sorted(day for day, items in days.items() if min(i.properties["eo:cloud_cover"] for i in items) <= POST_CLOUD)


def scene_bands(date: str, bounds: tuple[float, ...], lonlat: tuple[float, ...]) -> dict[str, np.ndarray]:
    items = search(lonlat, date).get(date)
    if not items:
        raise SystemExit(f"No Sentinel-2 scene on {date}")
    return load(items, bounds)


def baseline(window: str, bounds: tuple[float, ...], lonlat: tuple[float, ...]) -> dict[str, np.ndarray]:
    """Median of every clear pass in the window, so one hazy day doesn't set the baseline."""
    cached = CACHE / f"{'_'.join(map(str, lonlat))}_{window.replace('/', '_')}.joblib"
    if cached.exists():
        return joblib.load(cached)

    stacks: dict[str, list] = {name: [] for name in BANDS}
    for items in search(lonlat, window).values():
        if min(item.properties["eo:cloud_cover"] for item in items) > 60:
            continue
        scene = load(items, bounds)
        clear = np.isin(scene["scl"], CLEAR)
        for name in BANDS:
            stacks[name].append(np.where(clear, scene[name], np.nan))

    bands = {name: np.nanmedian(np.stack(stack), axis=0) for name, stack in stacks.items()}
    bands["scl"] = np.where(np.isnan(bands["red"]), 0, CLEAR[0])
    bands["transform"] = scene["transform"]
    CACHE.mkdir(exist_ok=True)
    joblib.dump(bands, cached)
    return bands


def forest_mask(lonlat: tuple[float, ...], bands: dict) -> np.ndarray:
    """ESA WorldCover tree cover on the scene grid, so fields that lose green are not flagged."""
    west, south, east, north = lonlat
    tiles = {
        f"N{int(lat // 3 * 3):02d}W{int(-(lon // 3 * 3)):03d}"
        for lat in (south, north)
        for lon in (west, east)
    }
    forest = np.zeros(bands["red"].shape, bool)
    for tile in tiles:
        with rasterio.open(WORLDCOVER.format(tile=tile)) as src:
            with WarpedVRT(src, crs=CRS, transform=bands["transform"], width=forest.shape[1], height=forest.shape[0]) as vrt:
                forest |= vrt.read(1) == TREE_COVER
    return forest


def ratio(bands: dict, a: str, b: str) -> np.ndarray:
    return (bands[a] - bands[b]) / (bands[a] + bands[b] + 1e-6)


def features(pre: dict, post: dict) -> np.ndarray:
    """One row of indices and band changes per pixel, plus the change averaged over the neighbourhood."""
    columns = []
    for a, b in INDICES.values():
        before, after = ratio(pre, a, b), ratio(post, a, b)
        drop = np.nan_to_num(before - after)
        columns += [before, after, drop, *(uniform_filter(drop, size) for size in (5, 11, 21))]
    for name in ["red", "nir", "swir16", "swir22"]:
        columns += [post[name], post[name] - pre[name]]
    return np.stack(columns, axis=-1)


def detect(pre: dict, post: dict, models: dict, forest: np.ndarray | None = None) -> tuple[np.ndarray, np.ndarray]:
    """Severity per pixel (0 none, 2 moderate, 3 high) and where both scenes were clear."""
    valid = np.isin(pre["scl"], CLEAR) & np.isin(post["scl"], CLEAR)
    severity = np.zeros(valid.shape, "uint8")
    if valid.any():
        rows = features(pre, post)[valid]
        damaged = models["damage"].predict_proba(rows)[:, 1] > 0.5
        high = models["severity"].predict_proba(rows)[:, 1] > 0.5
        severity[valid] = np.where(damaged, np.where(high, 3, 2), 0)
    if forest is not None:
        severity[~forest] = 0
    kept = sieve((severity > 0).astype("uint8"), MIN_PIXELS).astype(bool)
    return np.where(kept, severity, 0), valid


def clearing(scene: dict, valid: np.ndarray, damaged: np.ndarray, forest: np.ndarray, ref: np.ndarray, last: np.ndarray) -> np.ndarray:
    """Forest that turned to bare soil, seen on this pass and the clear one before it.

    Salvage crews leave bare ground. Each pixel is compared with its first clear pass
    after the storm, minus the change in intact forest, so the season doesn't count.
    """
    now = np.stack([ratio(scene, *INDICES["ndvi"]), ratio(scene, *INDICES["nbr"])])
    first = valid & np.isnan(ref[0])
    ref[:, first] = now[:, first]
    intact = valid & forest & ~damaged
    bare = scene["scl"] == 5
    if not intact.any() or bare[intact].mean() > 0.5:  # haze read as bare soil
        return np.zeros(valid.shape, bool)

    drop = ref - now
    drop -= np.nanmedian(drop[:, intact], axis=1)[:, None, None]
    hit = valid & bare & (drop > CLEARED_DROP).all(axis=0)
    cleared = hit & last
    last[valid] = hit[valid]
    return cleared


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


def run(zone: str, dates: list[str], truth: Path | None = None) -> dict[str, float] | None:
    lonlat = ZONES[zone]
    bounds = tuple(gpd.GeoSeries([box(*lonlat)], crs=4326).to_crs(CRS).total_bounds)
    pre = baseline(PRE_WINDOW, bounds, lonlat)
    forest = forest_mask(lonlat, pre)
    models = joblib.load(MODEL)

    # Pixels are judged on the first scene where they are clear, so later scenes
    # only fill cloud gaps and don't pick up crops or logging after the storm.
    detect_until = str(np.datetime64(EVENT["date"]) + np.timedelta64(DETECT_DAYS, "D"))
    shape = pre["red"].shape
    checked = np.zeros(shape, bool)
    damaged = np.zeros(shape, bool)
    cleared = np.zeros(shape, bool)
    background = np.zeros(shape, bool)
    ref = np.full((2, *shape), np.nan)
    last = np.zeros(shape, bool)
    found, salvaged = [], []
    for date in sorted(dates):
        scene = scene_bands(date, bounds, lonlat)
        severity, valid = detect(pre, scene, models, forest)
        severity[checked | (date > detect_until)] = 0
        for grade in (2, 3):
            found.append(to_polygons(severity == grade, pre["transform"]).assign(date=date, severity=grade))
        damaged |= severity > 0
        checked |= valid

        bare = clearing(scene, valid, damaged, forest, ref, last)
        background |= sieve((bare & forest & ~damaged).astype("uint8"), MIN_PIXELS).astype(bool)
        new = sieve((bare & damaged & ~cleared).astype("uint8"), MIN_PIXELS).astype(bool)
        salvaged.append(to_polygons(new, pre["transform"]).assign(date=date))
        cleared |= new

    polygons = gpd.GeoDataFrame(pd.concat(found, ignore_index=True), crs=CRS)
    print(zone, f"{polygons.area_ha.sum():.0f} ha damaged:", write_layer(polygons, zone, "detected-damage"))
    polygons = gpd.GeoDataFrame(pd.concat(salvaged, ignore_index=True), crs=CRS)
    print(zone, f"{polygons.area_ha.sum():.0f} ha cleared:", write_layer(polygons, zone, "cleared-forest"))
    # The same test on intact forest shows how much normal logging and misreads add.
    intact = forest & ~damaged
    shares = {"damaged": round(cleared.sum() / max(damaged.sum(), 1), 3), "intact": round(background[intact].mean(), 3)}
    (LAYERS_DIR / zone / "clearing-metrics.json").write_text(json.dumps({"until": max(dates), **shares}) + "\n")
    print(zone, "cleared share", shares)
    if not truth:
        return None

    scores = evaluate(damaged, checked, pre["transform"], truth, bounds)
    out = LAYERS_DIR / zone / "detection-metrics.json"
    out.write_text(json.dumps({"pre": PRE_WINDOW, "post": max(dates), **scores}) + "\n")
    print(zone, scores)
    return scores


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("zone", choices=ZONES)
    parser.add_argument("--dates", nargs="*", help="passes after the storm (default: every clear one in event.json's window)")
    parser.add_argument("--evaluate", type=Path, help="extracted GDB_EMSN233 folder")
    args = parser.parse_args()

    dates = args.dates or clear_passes(ZONES[args.zone], f"{EVENT['date']}/{EVENT['until']}")
    run(args.zone, dates, args.evaluate)


if __name__ == "__main__":
    main()
