# AfterK Disaster Evaluator

A map-based dashboard for post-storm damage assessment. After a windstorm hit the Marinha Grande area, the damage took too long to repair and there was no quick way to see it as a whole. This project answers that: where the damage is, how severe, and what is still outstanding, so the people responding can decide where to act first. It is built to be reused for future storms and for the current situation.

## What it does

Damage reports appear as points on a map with a category (fallen tree, damaged house, broken street light), a severity score, and an active or resolved status. You can filter and recolor categories, switch between pre and post storm imagery, and change the basemap from satellite imagery to a street map or a semantic OSM mask (buildings, water, roads, land use). Right-clicking drops a note, and new imagery can be imported through the settings panel.

The map works without the backend and falls back to embedded demo data if the API is unreachable.

## Try it

The dashboard is hosted on GitHub Pages: [AfterK Disaster Evaluator](https://tiagosantos16.github.io/AfterK_disaster_evaluator/)

The live demo runs without a backend — the map, damage points, timeline, and satellite imagery all work from static files committed to the repo.

The demo ships with satellite images downloaded ahead of time, so every zone and date is covered. To keep the page light it includes only a couple of the band views; for the full set of data sources, clone the repo and run it locally.

### Run locally

You need Python 3.11+ and Node 22+.

**Frontend** (no backend required — falls back to demo data):

```
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

**Backend** (optional — needed for live Sentinel-2 imagery from Copernicus):

```
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

Copy `.env.example` to `.env` and fill in your Copernicus CDSE credentials (free at https://dataspace.copernicus.eu/). Then:

```
uvicorn app.main:app --reload --port 8000
```

The frontend will connect to the backend automatically when `VITE_API_BASE_URL=http://localhost:8000` is set in `.env`.

**Tests:**

```
cd frontend && npm test        # 31 vitest tests
cd backend && python -m pytest -q   # 24 pytest tests
cd pipeline && python -m pytest -q  # 6 pytest tests
```

## Damage layers

Three overlays show real Storm Kristin data for each zone:

- **Forest damage (Copernicus)**: damaged forest mapped by Copernicus EMS in [EMSN233](https://riskandrecovery.emergency.copernicus.eu/EMSN233/), graded low, moderate or high.
- **Detected from Sentinel-2**: damaged forest found by a small classifier. It compares each Sentinel-2 pass after the storm with the median of every clear pass from November to the storm, using the change in four indices (NDVI, NBR, NDMI and red edge) and how much the area around each pixel changed. It was trained on the Copernicus map of Leiria and only flags pixels that ESA WorldCover marks as tree cover. Each pixel is judged on the first pass where it is not under cloud, so damage appears on the timeline when it was first visible. On the two zones it never saw, it matches Copernicus with F1 0.75 in Marinha Grande and 0.63 in Ourém, up from 0.74 and 0.48 with a single NDVI threshold. A second classifier grades each damaged area as moderate or high severity, and agrees with the Copernicus grade for about 6 in 10 hectares on those zones.
- **Blocked roads**: road stretches EMSN233 marks as likely blocked by fallen trees. Each one is ranked by how many metres of residential street it cuts off from the main roads, and the sidebar lists the ones to clear first. Each one can be marked as clearing or cleared for the date shown on the timeline, so the sidebar counts how many are cleared and how much street is reconnected on any day. With the backend running, progress is stored there and shared by everyone using it; the hosted demo keeps it in the browser.

The zone summary in the sidebar adds it up for the date on the timeline: hectares of damaged forest, how much of it is high severity, roads cleared and how much street is still cut off, with a small chart of that last number across the dates. Its buttons export the blockages as CSV and the damage as GeoJSON for crews.

The overlays are static GeoJSON files in `frontend/public/layers`, built with the scripts in `pipeline/`:

```
cd pipeline
pip install -r requirements.txt
python emsn233.py path/to/GDB_EMSN233
python train.py path/to/GDB_EMSN233
python windthrow.py marinha-grande --evaluate path/to/GDB_EMSN233
```

The trained model is kept in `pipeline/models`, so `train.py` only needs to run again to retrain it. The storm, its zones and the dates to follow it are set in `pipeline/event.json`. `windthrow.py` picks every pass after the storm with a tile under 30% cloud, or the ones given with `--dates`. For a new storm, change `event.json`: while today is inside its window, the weekly `Update damage layers` workflow runs `update.py` on every zone and commits the new layers.

Nothing is shown before the storm date, so moving the timeline shows the damage as it was known on each day. The timeline has every Sentinel-2 pass from January to March where the zone is mostly clear (16 for Marinha Grande and Leiria, 8 for Ourém), plus the storm days. The dates live in `data/capture-dates.json`, which the frontend and backend both read.

## Project snapshot

- React 18, TypeScript, Vite, deck.gl, MapLibre GL
- FastAPI backend with a static dataset catalog under /api/v1
- 3 damage categories, pre/post comparison, 3 basemap modes
- 31 frontend unit tests (vitest), 24 backend tests and 6 pipeline tests (pytest)
- Deployed to GitHub Pages by CI on every push to main
- Supabase (PostGIS + REST) planned as the data layer once real data is wired in

## Status and next steps

The field reports are still demo data, but the overlays above come from real Copernicus and Sentinel-2 data. Next is Sentinel-1 radar, so damage under cloud shows up sooner, and packaging the dashboard and backend as a desktop app.

## Deployment

CI builds the static frontend and deploys it to GitHub Pages on every push to main. The hosted demo is fully static; the backend, with live imagery and shared road progress, runs locally only.
