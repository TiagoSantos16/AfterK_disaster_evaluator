from __future__ import annotations

import json
from pathlib import Path

# The storm being followed. Bounding boxes match frontend/src/config/cities.ts (west, south, east, north).
EVENT = json.loads((Path(__file__).parent / "event.json").read_text())
ZONES: dict[str, tuple[float, ...]] = {zone: tuple(bbox) for zone, bbox in EVENT["zones"].items()}

LAYERS_DIR = Path(__file__).resolve().parents[1] / "frontend" / "public" / "layers"


def write_layer(gdf, zone: str, name: str) -> Path:
    out = LAYERS_DIR / zone / f"{name}.geojson"
    out.parent.mkdir(parents=True, exist_ok=True)
    gdf.to_crs(4326).to_file(out, driver="GeoJSON", COORDINATE_PRECISION=5, WRITE_BBOX="NO")
    return out
