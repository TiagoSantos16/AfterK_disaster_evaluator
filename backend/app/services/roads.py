from __future__ import annotations

import os
import sqlite3
from pathlib import Path

DB_PATH = Path(os.getenv("ROADS_DB", Path(__file__).resolve().parents[2] / "roads.db"))


def _connect() -> sqlite3.Connection:
    connection = sqlite3.connect(DB_PATH)
    connection.execute(
        "CREATE TABLE IF NOT EXISTS road_updates ("
        "zone TEXT, rank INTEGER, date TEXT, status TEXT, PRIMARY KEY (zone, rank, date))"
    )
    return connection


def updates(zone: str) -> dict[str, list[dict[str, str]]]:
    with _connect() as connection:
        rows = connection.execute(
            "SELECT rank, status, date FROM road_updates WHERE zone = ? ORDER BY rank, date", (zone,)
        ).fetchall()
    found: dict[str, list[dict[str, str]]] = {}
    for rank, status, date in rows:
        found.setdefault(str(rank), []).append({"status": status, "date": date})
    return found


def set_status(zone: str, rank: int, status: str, date: str) -> None:
    with _connect() as connection:
        connection.execute("INSERT OR REPLACE INTO road_updates VALUES (?, ?, ?, ?)", (zone, rank, date, status))
