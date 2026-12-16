import geopandas as gpd
import pandas as pd
from shapely.geometry import LineString

from roads import rank_blockages

CRS = "EPSG:32629"


def network():
    # A main road along y=0, a village street off it at x=100 and a farm track at x=300.
    return gpd.GeoDataFrame(
        {"fclass": ["primary", "residential", "residential", "track"]},
        geometry=[
            LineString([(0, 0), (400, 0)]),
            LineString([(100, 0), (100, 200)]),
            LineString([(100, 200), (100, 500)]),
            LineString([(300, 0), (300, 100)]),
        ],
        crs=CRS,
    )


def obstruction(line, probability="high"):
    return gpd.GeoDataFrame({"probability": [probability]}, geometry=[line], crs=CRS)


def test_blockage_cutting_off_a_street_ranks_first():
    blocked = pd.concat(
        [obstruction(LineString([(100, 0), (100, 200)])), obstruction(LineString([(300, 0), (300, 100)]))],
        ignore_index=True,
    )
    blockages, isolated = rank_blockages(network(), blocked)

    first = blockages.iloc[0]
    assert first["rank"] == 1
    assert first["cut_off_m"] == 300
    assert blockages.iloc[1]["cut_off_m"] == 0
    assert round(isolated.length.sum()) == 300


def test_low_probability_obstructions_are_ignored():
    blockages, isolated = rank_blockages(network(), obstruction(LineString([(100, 0), (100, 200)]), "low"))
    assert blockages.empty
    assert isolated.empty
