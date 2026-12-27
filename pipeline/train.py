"""Train the windthrow classifier on a zone that Copernicus EMSN233 mapped.

One model learns where the forest is damaged inside the EMSN233 forest extent,
and a second learns which of those damaged pixels are high rather than moderate
severity. Run it on one zone (Leiria by default) and check it on the others with
windthrow.py --evaluate.
"""

from __future__ import annotations

import argparse
from pathlib import Path

import geopandas as gpd
import joblib
import numpy as np
from rasterio.features import rasterize
from shapely.geometry import box
from sklearn.ensemble import HistGradientBoostingClassifier

from emsn233 import SEVERITY
from windthrow import CLEAR, CRS, MODEL, PRE_WINDOW, baseline, features, scene_bands
from zones import ZONES

SAMPLES = 400_000


def classifier() -> HistGradientBoostingClassifier:
    return HistGradientBoostingClassifier(max_iter=300, class_weight="balanced", random_state=0)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="extracted GDB_EMSN233 folder")
    parser.add_argument("--zone", choices=ZONES, default="leiria")
    parser.add_argument("--pre", default=PRE_WINDOW)
    parser.add_argument("--post", default="2026-02-22", help="clear scene after the storm")
    args = parser.parse_args()

    lonlat = ZONES[args.zone]
    bounds = tuple(gpd.GeoSeries([box(*lonlat)], crs=4326).to_crs(CRS).total_bounds)
    pre = baseline(args.pre, bounds, lonlat)
    post = scene_bands(args.post, bounds, lonlat)

    gdb = next(args.folder.glob("*.gdb"))
    truth = gpd.read_file(args.folder / "VectorPackage" / "P01_DGWFA_Damaged_Areas.shp", bbox=bounds)
    forest = gpd.read_file(gdb, layer="Forest_Extent", bbox=bounds)
    shape, transform = post["red"].shape, post["transform"]
    # Low severity is rare in EMSN233 (under 1%), so it trains as moderate.
    grades = truth["Grading"].map(SEVERITY).clip(lower=2)
    severity = rasterize(zip(truth.geometry, grades), out_shape=shape, transform=transform, dtype="uint8")
    inside = rasterize(((g, 1) for g in forest.geometry), out_shape=shape, transform=transform).astype(bool)

    usable = inside & np.isin(pre["scl"], CLEAR) & np.isin(post["scl"], CLEAR)
    rows = np.random.default_rng(0).permutation(np.flatnonzero(usable))[:SAMPLES]
    table = features(pre, post)
    x = table.reshape(-1, table.shape[-1])[rows]
    y = severity.ravel()[rows]

    damaged = y > 0
    models = {
        "damage": classifier().fit(x, damaged),
        "severity": classifier().fit(x[damaged], y[damaged] == 3),
    }
    MODEL.parent.mkdir(exist_ok=True)
    joblib.dump(models, MODEL, compress=3)
    print(f"Trained on {len(rows)} pixels from {args.zone}:", MODEL)


if __name__ == "__main__":
    main()
