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
cd frontend && npm test        # 28 vitest tests
cd backend && python -m pytest -q   # 21 pytest tests
cd pipeline && python -m pytest -q  # 4 pytest tests
```

## Damage layers

Three overlays show real Storm Kristin data for each zone:

- **Forest damage (Copernicus)**: damaged forest mapped by Copernicus EMS in [EMSN233](https://riskandrecovery.emergency.copernicus.eu/EMSN233/), graded low, moderate or high.
- **Detected from Sentinel-2**: forest pixels whose NDVI dropped by more than 0.15 after the storm, compared with a clear scene from 29 Dec 2025. Every Sentinel-2 pass after the storm is checked, and each pixel is judged on the first one where it is not under cloud, so damage appears on the timeline when it was first visible. The threshold was tuned on Leiria. On Marinha Grande it matches the Copernicus map with 78% precision and 72% recall. Leiria and Ourém score lower (F1 0.54 and 0.48) because fields and clearings also lose green.
- **Blocked roads**: road stretches EMSN233 marks as likely blocked by fallen trees. Each one is ranked by how many metres of residential street it cuts off from the main roads, and the sidebar lists the ones to clear first. Each one can be marked as clearing or cleared for the date shown on the timeline, so the sidebar counts how many are cleared and how much street is reconnected on any day. Progress is saved in the browser for now.

The overlays are static GeoJSON files in `frontend/public/layers`, built with the scripts in `pipeline/`:

```
cd pipeline
pip install -r requirements.txt
python emsn233.py path/to/GDB_EMSN233
python windthrow.py marinha-grande --later 2026-01-28 2026-02-20 2026-03-17 --evaluate path/to/GDB_EMSN233
```

For a new storm, run `windthrow.py` with `--pre` and `--post` set to the closest clear Sentinel-2 dates, and add new passes with `--later` as they come in.

Nothing is shown before the storm date, so moving the timeline shows the damage as it was known on each day.

## Project snapshot

- React 18, TypeScript, Vite, deck.gl, MapLibre GL
- FastAPI backend with a static dataset catalog under /api/v1
- 3 damage categories, pre/post comparison, 3 basemap modes
- 28 frontend unit tests (vitest), 21 backend tests and 4 pipeline tests (pytest)
- Deployed to GitHub Pages by CI on every push to main
- Supabase (PostGIS + REST) planned as the data layer once real data is wired in

## Status and next steps

The damage points are still demo data, but the overlays above come from real Copernicus and Sentinel-2 data. Real data is the current focus: evaluating satellite sources (Sentinel-1 SAR, Landsat 8/9, Maxar Open Data, Copernicus EMS, national orthophotos) and building a small pipeline to pull pre and post imagery for an event automatically.

I'm training a change-detection model now. Once it is ready it will compare pre and post scenes and flag damaged areas automatically, replacing the placeholder points that currently stand in for the affected zones.

## Deployment

CI builds the static frontend and deploys it to GitHub Pages on every push to main. The dashboard is fully static; the backend runs locally only.
