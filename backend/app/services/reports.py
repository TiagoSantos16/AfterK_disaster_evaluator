from __future__ import annotations

import json
import sqlite3

from app.services import roads


def _connect() -> sqlite3.Connection:
    connection = sqlite3.connect(roads.DB_PATH)
    connection.execute(
        "CREATE TABLE IF NOT EXISTS reports (zone TEXT, id TEXT, feature TEXT, PRIMARY KEY (zone, id))"
    )
    connection.execute(
        "CREATE TABLE IF NOT EXISTS report_status (zone TEXT, id TEXT, status TEXT, PRIMARY KEY (zone, id))"
    )
    return connection


def reports(zone: str) -> dict:
    with _connect() as connection:
        imported = connection.execute("SELECT feature FROM reports WHERE zone = ? ORDER BY rowid", (zone,)).fetchall()
        status = connection.execute("SELECT id, status FROM report_status WHERE zone = ?", (zone,)).fetchall()
    return {"imported": [json.loads(feature) for (feature,) in imported], "status": dict(status)}


def add(zone: str, features: list[dict]) -> None:
    with _connect() as connection:
        connection.executemany(
            "INSERT OR REPLACE INTO reports VALUES (?, ?, ?)",
            [(zone, feature["properties"]["id"], json.dumps(feature)) for feature in features],
        )


def set_status(zone: str, report_id: str, status: str) -> None:
    with _connect() as connection:
        connection.execute("INSERT OR REPLACE INTO report_status VALUES (?, ?, ?)", (zone, report_id, status))
