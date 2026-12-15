"""Clip the Copernicus EMSN233 Storm Kristin products to each dashboard zone.

Download the geospatial data zip from
https://riskandrecovery.emergency.copernicus.eu/EMSN233/ and pass the extracted
GDB_EMSN233 folder.
"""

from __future__ import annotations

import argparse
from pathlib import Path

import geopandas as gpd
from shapely.geometry import box

from zones import ZONES, write_layer

SEVERITY = {"Low Severity": 1, "Moderate Severity": 2, "High Severity": 3}


def read_zone(path: Path, zone: str, layer: str | None = None) -> gpd.GeoDataFrame:
    area = gpd.GeoSeries([box(*ZONES[zone])], crs=4326).to_crs(32629)
    gdf = gpd.read_file(path, layer=layer, bbox=tuple(area.total_bounds))
    return gdf.clip(area)


def forest_damage(folder: Path, zone: str) -> gpd.GeoDataFrame:
    gdf = read_zone(folder / "VectorPackage" / "P01_DGWFA_Damaged_Areas.shp", zone)
    gdf = gpd.GeoDataFrame(
        {"severity": gdf["Grading"].map(SEVERITY), "forest": gdf["ForestType"]},
        geometry=gdf.geometry.simplify(5),
        crs=gdf.crs,
    )
    return gdf[~gdf.geometry.is_empty]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="extracted GDB_EMSN233 folder")
    args = parser.parse_args()

    for zone in ZONES:
        damage = forest_damage(args.folder, zone)
        print(zone, "forest damage:", write_layer(damage, zone, "forest-damage"))


if __name__ == "__main__":
    main()
