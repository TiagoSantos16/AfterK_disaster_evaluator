"""Re-run detection on every zone while event.json's window is still open."""

from __future__ import annotations

from datetime import date

from windthrow import clear_passes, run
from zones import EVENT, ZONES


def main() -> None:
    if date.today().isoformat() > EVENT["until"]:
        print(f"{EVENT['name']} was followed until {EVENT['until']}, nothing to update")
        return
    for zone, lonlat in ZONES.items():
        run(zone, clear_passes(lonlat, f"{EVENT['date']}/{date.today().isoformat()}"))


if __name__ == "__main__":
    main()
