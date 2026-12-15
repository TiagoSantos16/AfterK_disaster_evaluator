from __future__ import annotations

from pathlib import Path

# Same bounding boxes as frontend/src/config/cities.ts (west, south, east, north).
ZONES: dict[str, tuple[float, float, float, float]] = {
    "marinha-grande": (-9.05, 39.71, -8.88165, 39.79),
    "leiria": (-8.91138, 39.668, -8.689, 39.812),
    "ourem": (-8.60296, 39.63896, -8.54682, 39.67507),
}

LAYERS_DIR = Path(__file__).resolve().parents[1] / "frontend" / "public" / "layers"


def write_layer(gdf, zone: str, name: str) -> Path:
    out = LAYERS_DIR / zone / f"{name}.geojson"
    out.parent.mkdir(parents=True, exist_ok=True)
    gdf.to_crs(4326).to_file(out, driver="GeoJSON", COORDINATE_PRECISION=5, WRITE_BBOX="NO")
    return out
