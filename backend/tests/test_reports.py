from fastapi.testclient import TestClient

from app.main import app
from app.services import roads

REPORT = {
    "type": "Feature",
    "geometry": {"type": "Point", "coordinates": [-8.8, 39.74]},
    "properties": {
        "id": "csv-1",
        "class": "fallen_tree",
        "severity": 0.6,
        "status": "active",
        "description": "Pine across the road",
        "timestamp": "2026-01-29T09:00:00Z",
    },
}


def test_imported_reports_and_their_status_are_shared(tmp_path, monkeypatch):
    monkeypatch.setattr(roads, "DB_PATH", tmp_path / "roads.db")
    client = TestClient(app)

    assert client.get("/api/v1/reports/leiria").json() == {"imported": [], "status": {}}
    assert client.post("/api/v1/reports/leiria", json={"features": [REPORT]}).status_code == 204
    client.put("/api/v1/reports/leiria/csv-1", json={"status": "resolved"})

    body = client.get("/api/v1/reports/leiria").json()
    assert body["status"] == {"csv-1": "resolved"}
    assert body["imported"] == [REPORT]
    assert client.get("/api/v1/reports/ourem").json()["imported"] == []


def test_report_import_rejects_bad_points():
    bad = {**REPORT, "properties": {**REPORT["properties"], "severity": 3}}
    assert TestClient(app).post("/api/v1/reports/leiria", json={"features": [bad]}).status_code == 422
