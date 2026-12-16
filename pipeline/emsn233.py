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

from roads import rank_blockages
from zones import ZONES, write_layer

SEVERITY = {"Low Severity": 1, "Moderate Severity": 2, "High Severity": 3}
PROBABILITY = {
    "Class 01 - High Probability": "high",
    "Class 02 - Medium Probability": "medium",
    "Class 03 - Low Probability": "low",
}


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


def road_obstructions(folder: Path, zone: str) -> gpd.GeoDataFrame:
    gdf = read_zone(folder / "VectorPackage" / "P02_DROCFT_Road_Obstructions.shp", zone)
    gdf = gdf[gdf["dmg_prob"].notna()]
    return gpd.GeoDataFrame(
        {"probability": gdf["dmg_prob"].map(PROBABILITY), "road": gdf["obj_type"]},
        geometry=gdf.geometry,
        crs=gdf.crs,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="extracted GDB_EMSN233 folder")
    args = parser.parse_args()

    gdb = next(args.folder.glob("*.gdb"))
    for zone in ZONES:
        damage = forest_damage(args.folder, zone)
        print(zone, "forest damage:", write_layer(damage, zone, "forest-damage"))

        roads = read_zone(gdb, zone, layer="Road_network_OSM")
        blocked, isolated = rank_blockages(roads, road_obstructions(args.folder, zone))
        print(zone, "blocked roads:", write_layer(blocked, zone, "blocked-roads"))
        print(zone, "cut-off streets:", write_layer(isolated, zone, "cut-off-streets"))


if __name__ == "__main__":
    main()
