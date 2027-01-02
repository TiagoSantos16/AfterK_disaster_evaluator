import geopandas as gpd
from shapely.geometry import Point

from emsn234 import reports, road_damage
from zones import ZONES


def write(folder, name, rows):
    west, south, east, north = ZONES["ourem"]
    point = Point((west + east) / 2, (south + north) / 2)
    gdf = gpd.GeoDataFrame(rows, geometry=[point] * len(rows), crs=4326).to_crs(32629)
    gdf.to_file(folder / f"{name}.shp")


def test_damaged_buildings_trees_and_poles_become_reports(tmp_path):
    vectors = tmp_path / "VectorPackage"
    vectors.mkdir()
    write(vectors, "P01_UDA_Buildings", [
        {"obj_type": "Building", "DamageClas": "No visible damage"},
        {"obj_type": "Building", "DamageClas": "Destroyed (complete collapse)"},
    ])
    write(vectors, "P01_UDA_Features", [
        {"obj_type": "Fallen or damaged trees", "DamageClas": "Fallen or damaged trees"},
        {"obj_type": "Power poles", "DamageClas": "No damage"},
        {"obj_type": "Power poles", "DamageClas": "Disrupted (functionality impaired)"},
    ])

    gdf = reports(tmp_path, "ourem")
    assert sorted(gdf["class"]) == ["broken_light", "damaged_house", "fallen_tree"]
    assert gdf.loc[gdf["class"] == "damaged_house", "severity"].item() == 1.0


def test_only_impassable_roads_count_as_obstructions(tmp_path):
    vectors = tmp_path / "VectorPackage"
    vectors.mkdir()
    write(vectors, "P01_UDA_Roads", [
        {"obj_type": "track", "DamageClas": "No damage"},
        {"obj_type": "track", "DamageClas": "Slightly affected"},
        {"obj_type": "track", "DamageClas": "Destroyed or non-functional"},
        {"obj_type": "residential", "DamageClas": "Disrupted (functionality impaired)"},
    ])

    assert sorted(road_damage(tmp_path, "ourem")["probability"]) == ["high", "medium"]
