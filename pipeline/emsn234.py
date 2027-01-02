"""Turn the Copernicus EMSN234 drone damage survey into field reports.

EMSN234 photo-interpreted buildings, fallen trees and power poles in Ourém and
Figueiró dos Vinhos from drone flights on 29 and 31 March 2026. Download the
geospatial data zip from https://riskandrecovery.emergency.copernicus.eu/EMSN234/
and pass the extracted GDB_EMSN234 folder. With --emsn233, the surveyed road
damage joins the EMSN233 obstructions and the blocked roads are ranked again.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import geopandas as gpd
import pandas as pd

from emsn233 import read_zone, road_obstructions
from roads import rank_blockages
from zones import write_layer

REPORTS_DIR = Path(__file__).resolve().parents[1] / "data" / "reports"
SURVEYED = "2026-03-31T00:00:00Z"
BUILDINGS = {
    "Minor damage (roof damage, small debris)": 0.3,
    "Moderate damage (partial structural impact)": 0.55,
    "Severe damage (significant structural failure)": 0.8,
    "Destroyed (complete collapse)": 1.0,
}
ROADS = {"Destroyed or non-functional": "high", "Disrupted (functionality impaired)": "medium"}


def reports(folder: Path, zone: str) -> gpd.GeoDataFrame:
    vectors = folder / "VectorPackage"
    buildings = read_zone(vectors / "P01_UDA_Buildings.shp", zone)
    buildings = buildings[buildings["DamageClas"].isin(BUILDINGS)].assign(
        **{"class": "damaged_house"}, severity=lambda df: df["DamageClas"].map(BUILDINGS)
    )
    features = read_zone(vectors / "P01_UDA_Features.shp", zone)
    trees = features[features["obj_type"] == "Fallen or damaged trees"].assign(**{"class": "fallen_tree"}, severity=0.5)
    poles = features[(features["obj_type"] == "Power poles") & (features["DamageClas"] != "No damage")]
    poles = poles.assign(**{"class": "broken_light"}, severity=0.7)

    gdf = gpd.GeoDataFrame(pd.concat([buildings, trees, poles], ignore_index=True), crs=buildings.crs).to_crs(4326)
    gdf["description"] = gdf["obj_type"] + ": " + gdf["DamageClas"] + " (Copernicus EMSN234 drone survey)"
    return gdf


def road_damage(folder: Path, zone: str) -> gpd.GeoDataFrame:
    gdf = read_zone(folder / "VectorPackage" / "P01_UDA_Roads.shp", zone)
    gdf = gdf[gdf["DamageClas"].isin(ROADS)]
    return gpd.GeoDataFrame(
        {"probability": gdf["DamageClas"].map(ROADS), "road": gdf["obj_type"]}, geometry=gdf.geometry, crs=gdf.crs
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="extracted GDB_EMSN234 folder")
    parser.add_argument("--zone", default="ourem")
    parser.add_argument("--emsn233", type=Path, help="extracted GDB_EMSN233 folder")
    args = parser.parse_args()

    gdf = reports(args.folder, args.zone)
    features = [
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [round(row.geometry.x, 5), round(row.geometry.y, 5)]},
            "properties": {
                "id": f"{args.zone}-{index + 1}",
                "class": row["class"],
                "severity": row["severity"],
                "status": "active",
                "description": row["description"],
                "timestamp": SURVEYED,
            },
        }
        for index, row in gdf.iterrows()
    ]
    REPORTS_DIR.mkdir(exist_ok=True)
    out = REPORTS_DIR / f"{args.zone}.geojson"
    out.write_text(json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False) + "\n")
    print(args.zone, gdf["class"].value_counts().to_dict(), out)

    if args.emsn233:
        obstructions = pd.concat([road_obstructions(args.emsn233, args.zone), road_damage(args.folder, args.zone)])
        roads = read_zone(next(args.emsn233.glob("*.gdb")), args.zone, layer="Road_network_OSM")
        blocked, isolated = rank_blockages(roads, gpd.GeoDataFrame(obstructions, crs=roads.crs))
        print(args.zone, "blocked roads:", write_layer(blocked, args.zone, "blocked-roads"))
        print(args.zone, "cut-off streets:", write_layer(isolated, args.zone, "cut-off-streets"))


if __name__ == "__main__":
    main()
