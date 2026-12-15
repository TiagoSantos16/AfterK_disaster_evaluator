import numpy as np

from windthrow import detect


def scene(ndvi, scl=4):
    red = np.full((20, 20), 0.1, dtype="float32")
    nir = red * (1 + ndvi) / (1 - ndvi)
    return {"red": red, "nir": nir, "scl": np.full((20, 20), scl, dtype="float32")}


def test_forest_with_large_ndvi_drop_is_damaged():
    pre = scene(0.8)
    post = scene(0.8)
    post["nir"][:10] = scene(0.4)["nir"][:10]

    mask, valid = detect(pre, post, threshold=0.15)
    assert mask[:10].all()
    assert not mask[10:].any()
    assert valid.all()


def test_clouds_and_non_forest_are_skipped():
    pre = scene(0.3)
    post = scene(0.0)
    mask, _ = detect(pre, post, threshold=0.15)
    assert not mask.any()

    cloudy = scene(0.4, scl=9)
    mask, valid = detect(scene(0.8), cloudy, threshold=0.15)
    assert not mask.any()
    assert not valid.any()
