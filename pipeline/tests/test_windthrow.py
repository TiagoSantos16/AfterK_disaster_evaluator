import numpy as np

import windthrow
from windthrow import BANDS, clearing, detect, features


class DropModel:
    """Stands in for a trained model: true where NDVI dropped by more than the limit."""

    def __init__(self, limit):
        self.limit = limit

    def predict_proba(self, rows):
        hit = rows[:, 2] > self.limit
        return np.stack([~hit, hit], axis=1).astype(float)


MODELS = {"damage": DropModel(0.15), "severity": DropModel(0.3)}


def scene(ndvi, scl=4):
    red = np.full((20, 20), 0.1, dtype="float32")
    bands = {name: red.copy() for name in BANDS}
    bands["nir"] = red * (1 + ndvi) / (1 - ndvi)
    bands["scl"] = np.full((20, 20), scl, dtype="float32")
    return bands


def test_features_put_ndvi_drop_third():
    rows = features(scene(0.8), scene(0.4))
    assert rows.shape[:2] == (20, 20)
    assert np.allclose(rows[..., 2], 0.4, atol=1e-3)


def test_damage_is_graded_where_the_model_says():
    post = scene(0.8)
    post["nir"][:10] = scene(0.4)["nir"][:10]
    post["nir"][10:15] = scene(0.6)["nir"][10:15]

    severity, valid = detect(scene(0.8), post, MODELS)
    assert (severity[:10] == 3).all()
    assert (severity[10:15] == 2).all()
    assert not severity[15:].any()
    assert valid.all()


def test_clouds_and_non_forest_are_skipped():
    forest = np.zeros((20, 20), bool)
    severity, _ = detect(scene(0.8), scene(0.4), MODELS, forest)
    assert not severity.any()

    severity, valid = detect(scene(0.8), scene(0.4, scl=9), MODELS)
    assert not severity.any()
    assert not valid.any()


def test_clearing_needs_bare_soil_on_two_passes():
    damaged = np.zeros((20, 20), bool)
    damaged[:10] = True
    forest = np.ones((20, 20), bool)
    valid = np.ones((20, 20), bool)
    ref, last = np.full((2, 20, 20), np.nan), np.zeros((20, 20), bool)

    salvaged = scene(0.6)
    salvaged["nir"][:5] = scene(0.2)["nir"][:5]
    salvaged["swir22"][:5] = salvaged["nir"][:5]
    salvaged["scl"][:5] = 5

    assert not clearing(scene(0.6), valid, damaged, forest, ref, last).any()
    assert not clearing(salvaged, valid, damaged, forest, ref, last).any()
    cleared = clearing(salvaged, valid, damaged, forest, ref, last)
    assert cleared[:5].all()
    assert not cleared[5:].any()


class Item:
    def __init__(self, cloud):
        self.properties = {"eo:cloud_cover": cloud}


def test_clear_passes_keeps_days_with_a_clear_tile(monkeypatch):
    days = {"2026-02-10": [Item(100)], "2026-02-05": [Item(80), Item(21)], "2026-02-20": [Item(0)]}
    monkeypatch.setattr(windthrow, "search", lambda lonlat, window: days)
    assert windthrow.clear_passes((0, 0, 1, 1), "2026-01-28/2026-03-31") == ["2026-02-05", "2026-02-20"]
