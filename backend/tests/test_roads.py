from fastapi.testclient import TestClient

from app.main import app
from app.services import roads


def test_road_updates_are_shared(tmp_path, monkeypatch):
    monkeypatch.setattr(roads, "DB_PATH", tmp_path / "roads.db")
    client = TestClient(app)

    assert client.get("/api/v1/roads/leiria").json() == {}
    client.put("/api/v1/roads/leiria/1", json={"status": "working", "date": "2026-02-20"})
    client.put("/api/v1/roads/leiria/1", json={"status": "cleared", "date": "2026-03-17"})
    client.put("/api/v1/roads/leiria/1", json={"status": "cleared", "date": "2026-02-20"})

    assert client.get("/api/v1/roads/leiria").json() == {
        "1": [{"status": "cleared", "date": "2026-02-20"}, {"status": "cleared", "date": "2026-03-17"}]
    }
    assert client.get("/api/v1/roads/ourem").json() == {}


def test_road_update_rejects_bad_status():
    response = TestClient(app).put("/api/v1/roads/leiria/1", json={"status": "gone", "date": "2026-02-20"})
    assert response.status_code == 422
