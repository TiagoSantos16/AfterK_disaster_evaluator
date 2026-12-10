from __future__ import annotations

import json
from pathlib import Path

from app.schemas.damage import DatasetConfig, DamagePoint, TimelineConfig


def _damage_point(
    point_id: str,
    class_name: str,
    coordinates: tuple[float, float],
    severity: float,
    status: str,
    description: str,
    timestamp: str,
) -> DamagePoint:
    return DamagePoint.model_validate(
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": coordinates},
            "properties": {
                "id": point_id,
                "class": class_name,
                "severity": severity,
                "status": status,
                "description": description,
                "timestamp": timestamp,
            },
        }
    )


DEMO_DIR = Path(__file__).resolve().parents[3] / "data" / "demo"


def _load_points(zone: str) -> list[DamagePoint]:
    collection = json.loads((DEMO_DIR / f"{zone}.geojson").read_text(encoding="utf-8"))
    return [DamagePoint.model_validate(feature) for feature in collection["features"]]


DATASETS: list[DatasetConfig] = [
    DatasetConfig(
        id="marinha-grande-storm",
        name="Target Region: Marinha Grande & Leiria",
        city="Leiria, Portugal",
        coordinates=(-8.9315, 39.7495),
        zoom=13.0,
        description="Windstorm aftermath with power and housing damage near industrial and residential blocks.",
        rawRasterUrl="https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        bounds=(-9.051361, 39.717751, -8.76709, 39.783213),
        timeline=TimelineConfig(start="2026-01-18", eventDate="2026-01-27", end="2026-03-17"),
        defaultPoints=_load_points("marinha-grande"),
    ),
    DatasetConfig(
        id="leiria-fuel-risk",
        name="Leiria District Wildfire Fuel Risk",
        city="Leiria District, Portugal",
        coordinates=(-8.8071, 39.7436),
        zoom=12.6,
        description="High-risk roadside vegetation and ignition corridors requiring preemptive clearing.",
        rawRasterUrl="https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png",
        defaultPoints=[
            _damage_point(
                "lr-001",
                "wildfire_hazard",
                (-8.8032, 39.7462),
                0.93,
                "active",
                "Dense dry fuel accumulation near roadway edge.",
                "2026-07-22T16:14:00Z",
            ),
            _damage_point(
                "lr-002",
                "wildfire_hazard",
                (-8.8118, 39.7397),
                0.85,
                "active",
                "Wind-exposed brush corridor within utility right-of-way.",
                "2026-07-22T17:02:00Z",
            ),
            _damage_point(
                "lr-003",
                "blocked_road",
                (-8.7986, 39.7444),
                0.67,
                "active",
                "Emergency access road partially blocked by debris piles.",
                "2026-07-22T15:08:00Z",
            ),
            _damage_point(
                "lr-004",
                "fallen_tree",
                (-8.8151, 39.7473),
                0.53,
                "resolved",
                "Tree cleared from turnout lane adjacent to pine stand.",
                "2026-07-22T14:35:00Z",
            ),
        ],
    ),
]


def get_dataset_catalog() -> list[DatasetConfig]:
    return DATASETS


def get_dataset_or_none(dataset_id: str) -> DatasetConfig | None:
    for dataset in DATASETS:
        if dataset.id == dataset_id:
            return dataset
    return None

