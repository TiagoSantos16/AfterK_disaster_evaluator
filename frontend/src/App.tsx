import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";

import { datasets as initialDatasets, getDefaultDataset } from "./config/datasets";
import { DEFAULT_CATEGORY_COLORS } from "./config/categoryColors";
import { collectRasterBlobUrls, filterVisiblePoints } from "./utils/damage";
import { cities, findCity, isSentinelSource, isDemoSourceAvailable } from "./config/cities";
import { stopsFromScenes } from "./utils/timeline";
import { layersAsOf } from "./utils/zoneLayers";
import { parseReports } from "./utils/reports";
import { statusOn, withStatus } from "./utils/roads";
import { useTimeline } from "./hooks/useTimeline";
import { useIncidents } from "./hooks/useIncidents";
import { useZoneLayers, visibleLayers } from "./hooks/useZoneLayers";
import { useRoadProgress } from "./hooks/useRoadProgress";
import { useReports } from "./hooks/useReports";
import TimelineBar from "./components/TimelineBar";
import NoteModal from "./components/NoteModal";
import IncidentNoteModal from "./components/IncidentNoteModal";
import Sidebar from "./components/Sidebar";
import "./styles/base.css";
import "./styles/sidebar.css";
import "./styles/modals.css";
import "./styles/timeline.css";
import "./styles/responsive.css";
import {
  BasemapMode,
  CitySatelliteSource,
  DamageClass,
  DamagePoint,
  DatasetConfig,
  DatasetVariant,
  IncidentNote,
  MapNote,
  OverlayKey,
  Overlays,
  TimelineStop,
} from "./types/dataset";

const MapView = lazy(() => import("./components/MapView"));
const SettingsModal = lazy(() => import("./components/SettingsModal"));

type DamageFilters = Record<DamageClass, boolean>;

const ESRI_WORLD_IMAGERY_URL =
  "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

const initialOverlays: Overlays = {
  forestDamage: false,
  detectedDamage: true,
  clearedForest: true,
  blockedRoads: true,
};

const initialFilters: DamageFilters = {
  fallen_tree: true,
  damaged_house: true,
  broken_light: true,
};

const findDataset = (catalog: DatasetConfig[], datasetId: string): DatasetConfig => {
  return catalog.find((dataset) => dataset.id === datasetId) ?? getDefaultDataset();
};

const findVariant = (dataset: DatasetConfig, variantId: string): DatasetVariant => {
  return dataset.variants.find((variant) => variant.id === variantId) ?? dataset.variants[0];
};

function App() {
  const defaultDataset = getDefaultDataset();
  const [availableDatasets, setAvailableDatasets] = useState<DatasetConfig[]>(initialDatasets);
  const [activeDatasetId, setActiveDatasetId] = useState<string>(defaultDataset.id);
  const [activeVariantId, setActiveVariantId] = useState<string>(defaultDataset.defaultVariantId);
  const [activeSceneDate, setActiveSceneDate] = useState<string | null>(null);
  const [basemapMode, setBasemapMode] = useState<BasemapMode>("map");
  const [activeCityId, setActiveCityId] = useState<string>("marinha-grande");
  const [source, setSource] = useState<CitySatelliteSource>("sentinel-2-rgb");
  const [activeFilters, setActiveFilters] = useState<DamageFilters>(initialFilters);
  const [selectedPoint, setSelectedPoint] = useState<DamagePoint | null>(null);
  const [newNoteForm, setNewNoteForm] = useState<{ coordinates: [number, number] } | null>(null);
  const [incidentNoteForm, setIncidentNoteForm] = useState<{ point: DamagePoint } | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [showPoints, setShowPoints] = useState<boolean>(false);
  const incidents = useIncidents();
  const [overlays, setOverlays] = useState<Overlays>(initialOverlays);
  const [focus, setFocus] = useState<[number, number] | null>(null);
  const zone = useZoneLayers(activeCityId, overlays);
  const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
  const roads = useRoadProgress(activeCityId, API_BASE);
  const reports = useReports(activeCityId, API_BASE);
  const [importMessage, setImportMessage] = useState<string | null>(null);

  const activeDataset = useMemo(
    () => findDataset(availableDatasets, activeDatasetId),
    [availableDatasets, activeDatasetId]
  );
  const activeVariant = useMemo(() => findVariant(activeDataset, activeVariantId), [activeDataset, activeVariantId]);

  const activeCity = useMemo(() => findCity(activeCityId), [activeCityId]);

  const timeline = useTimeline(
    activeDataset.id,
    import.meta.env.VITE_API_BASE_URL,
    true,
    activeCity?.bbox ? [...activeCity.bbox] : null,
    source,
    activeCity?.captureDates,
    activeCity?.id
  );
  const timelineStops: TimelineStop[] = useMemo(
    () => stopsFromScenes(timeline.scenes),
    [timeline.scenes]
  );
  const selectedScene = useMemo(
    () => timeline.scenes.find((scene) => scene.date === activeSceneDate) ?? null,
    [timeline.scenes, activeSceneDate]
  );
  const eventDate = timeline.window?.eventDate ?? activeDataset.timeline?.eventDate;
  const zoneLayers = useMemo(() => {
    const layers = layersAsOf(zone.layers, activeSceneDate, eventDate);
    const statusOf = (rank: number) => statusOn(roads.updatesFor(rank), activeSceneDate ?? "");
    return { ...layers, blockedRoads: withStatus(layers.blockedRoads, statusOf) };
  }, [zone.layers, activeSceneDate, eventDate, roads.updates]);
  const shownLayers = useMemo(() => visibleLayers(zoneLayers, overlays), [zoneLayers, overlays]);
  const cutOffHistory = useMemo(() => {
    const blockages = zone.layers.blockedRoads?.features ?? [];
    const cleared = zone.layers.clearedForest?.features ?? [];
    return timeline.scenes.map(({ date }) => ({
      date,
      clearedHa: cleared
        .filter((feature) => feature.properties?.date <= date)
        .reduce((sum, feature) => sum + Number(feature.properties?.area_ha ?? 0), 0),
      cutOffM:
        eventDate && date < eventDate
          ? 0
          : blockages
              .filter((feature) => statusOn(roads.updatesFor(Number(feature.properties?.rank)), date) !== "cleared")
              .reduce((sum, feature) => sum + Number(feature.properties?.cut_off_m ?? 0), 0),
    }));
  }, [zone.layers.blockedRoads, zone.layers.clearedForest, timeline.scenes, eventDate, roads.updates]);

  useEffect(() => {
    const variantExists = activeDataset.variants.some((variant) => variant.id === activeVariantId);
    if (!variantExists) {
      setActiveVariantId(activeDataset.defaultVariantId);
    }
  }, [activeDataset, activeVariantId]);

  useEffect(() => {
    setSelectedPoint(null);
    setImportMessage(null);
  }, [activeCityId]);

  useEffect(() => {
    if (timeline.status === "loading" || selectedScene || timeline.scenes.length === 0) {
      return;
    }
    const eventDate = timeline.window?.eventDate ?? activeDataset.timeline?.eventDate;
    const targetMs = eventDate ? Date.parse(`${eventDate}T00:00:00Z`) : Number.NaN;
    const best = timeline.scenes.reduce(
      (bestScene, scene) => {
        if (!bestScene) {
          return scene;
        }
        const distance = Math.abs(Date.parse(`${scene.date}T00:00:00Z`) - targetMs);
        const bestDistance = Math.abs(Date.parse(`${bestScene.date}T00:00:00Z`) - targetMs);
        if (distance < bestDistance) {
          return scene;
        }
        if (distance === bestDistance && scene.date > bestScene.date) {
          return scene;
        }
        return bestScene;
      },
      timeline.scenes[0]
    );
    setActiveSceneDate(best.date);
  }, [timeline.status, timeline.scenes, timeline.window?.eventDate, activeDataset.timeline?.eventDate, selectedScene]);

  const handleSourceChange = useCallback((next: CitySatelliteSource) => {
    setSource(next);
    setBasemapMode("satellite");
  }, []);

  const visiblePoints = useMemo(() => {
    const all = reports.withStatus([...(activeCity?.defaultPoints ?? []), ...reports.imported]);
    return filterVisiblePoints(all, activeFilters, incidents.removedIds);
  }, [activeCity?.defaultPoints, reports, activeFilters, incidents.removedIds]);

  const sentinelBand = source === "sentinel-2-swir" ? "swir" : source === "sentinel-2-cir" ? "cire" : source === "sentinel-2-ndvi" ? "ndvi" : "truecolor";

  const isDemo = !API_BASE || timeline.status === "fallback";

  const activeRasterUrl =
    isSentinelSource(source) && selectedScene && activeSceneDate && activeCity?.bbox
      ? !isDemo
        ? `${API_BASE}/api/v1/imagery/sentinel2/${activeSceneDate}.png?bbox=${activeCity.bbox.join(",")}&bands=${sentinelBand}`
        : isDemoSourceAvailable(source)
          ? `imagery/${activeCity.id}_${sentinelBand}_${activeSceneDate}.png`
          : ESRI_WORLD_IMAGERY_URL
      : ESRI_WORLD_IMAGERY_URL;

  const handleToggleFilter = (damageClass: DamageClass) => {
    setActiveFilters((previous) => ({
      ...previous,
      [damageClass]: !previous[damageClass],
    }));
  };

  const handleToggleOverlay = (key: OverlayKey) => {
    setOverlays((previous) => ({ ...previous, [key]: !previous[key] }));
  };

  const handleImportReports = async (file: File) => {
    try {
      const { points, skipped } = parseReports(await file.text(), file.name, activeCityId);
      reports.addReports(points);
      setShowPoints(true);
      const note = skipped ? `, skipped ${skipped} without coordinates or a known category` : "";
      setImportMessage(`Imported ${points.length} reports from ${file.name}${note}.`);
    } catch {
      setImportMessage(`Could not read ${file.name}. Use a CSV with lat, lon and category columns, or GeoJSON points.`);
    }
  };

  const handleReportStatus = (point: DamagePoint, status: DamagePoint["properties"]["status"]) => {
    reports.setStatus(point.properties.id, status);
    setSelectedPoint({ ...point, properties: { ...point.properties, status } });
  };

  const handleSceneChange = (date: string) => {
    setActiveSceneDate(date);
    const variant = activeDataset.variants.find((item) => item.id === date);
    if (variant) {
      setActiveVariantId(variant.id);
    }
  };

  const handleRequestAddNote = useCallback((coordinates: [number, number]) => {
    setNewNoteForm({ coordinates });
  }, []);

  const handleSaveDataset = (dataset: DatasetConfig) => {
    setAvailableDatasets((current) => {
      const previous = current.find((existing) => existing.id === dataset.id);
      if (previous) {
        const kept = new Set(collectRasterBlobUrls(dataset));
        for (const url of collectRasterBlobUrls(previous)) {
          if (!kept.has(url)) {
            URL.revokeObjectURL(url);
          }
        }
      }
      const filtered = current.filter((existing) => existing.id !== dataset.id);
      return [...filtered, dataset];
    });
    setActiveDatasetId(dataset.id);
    setActiveVariantId(dataset.defaultVariantId);
  };

  const handleSaveNote = (note: MapNote) => {
    incidents.addMapNote(note);
    setNewNoteForm(null);
  };

  const handleRequestIncidentNote = (point: DamagePoint) => {
    setIncidentNoteForm({ point });
  };

  const handleSaveIncidentNote = (point: DamagePoint, note: IncidentNote) => {
    incidents.addIncidentNote(point.properties.id, note);
    setIncidentNoteForm(null);
  };

  const handleRemoveIncident = (pointId: string) => {
    incidents.removeIncident(pointId);
    setSelectedPoint((current) => (current && current.properties.id === pointId ? null : current));
  };

  return (
    <div className="app-shell">
      <Suspense fallback={<div className="map-wrapper" />}>
        <MapView
          dataset={activeDataset}
          points={visiblePoints}
          basemapMode={basemapMode}
          showPoints={showPoints}
          selectedPoint={selectedPoint}
          mapNotes={incidents.mapNotes}
          rawRasterUrl={activeRasterUrl}
          categoryColors={DEFAULT_CATEGORY_COLORS}
          incidentAnnotations={incidents.annotations}
          onTogglePriority={incidents.togglePriority}
          onRequestAddIncidentNote={handleRequestIncidentNote}
          onRemoveIncident={handleRemoveIncident}
          onRequestAddNote={handleRequestAddNote}
          onSelectPoint={setSelectedPoint}
          cities={cities}
          activeCityId={activeCityId}
          onCitySelect={setActiveCityId}
          dataLoading={timeline.status === "loading"}
          zoneLayers={shownLayers}
          focus={focus}
        />
      </Suspense>

      <Sidebar
        basemapMode={basemapMode}
        activeFilters={activeFilters}
        points={visiblePoints}
        mapNotes={incidents.mapNotes}
        selectedPoint={selectedPoint}
        incidentAnnotations={incidents.annotations}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((current) => !current)}
        onBasemapChange={setBasemapMode}
        onToggleFilter={handleToggleFilter}
        onImportReports={handleImportReports}
        importMessage={importMessage}
        onReportStatus={handleReportStatus}
        reportsShared={reports.shared}
        source={source}
        onSourceChange={handleSourceChange}
        demoMode={isDemo}
        activeCityId={activeCityId}
        showPoints={showPoints}
        onShowPointsToggle={setShowPoints}
        overlays={overlays}
        onToggleOverlay={handleToggleOverlay}
        blockedRoads={overlays.blockedRoads ? zoneLayers.blockedRoads : undefined}
        detectionMetrics={zone.metrics}
        clearingMetrics={zone.clearing}
        onFocus={setFocus}
        onRoadStatus={(rank, status) => activeSceneDate && roads.setStatus(rank, status, activeSceneDate)}
        zoneLayers={zoneLayers}
        cutOffHistory={cutOffHistory}
        activeDate={activeSceneDate}
        roadsShared={roads.shared}
      />

      <TimelineBar
        scenes={timeline.scenes}
        stops={timelineStops}
        activeSceneDate={activeSceneDate}
        eventDate={eventDate}
        source={source}
        sidebarCollapsed={sidebarCollapsed}
        onSceneChange={handleSceneChange}
      />

      <button
        type="button"
        className="gear-button"
        aria-label="Open settings"
        onClick={() => setSettingsOpen(true)}
      >
        ⚙
      </button>

      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            datasets={availableDatasets}
            onClose={() => setSettingsOpen(false)}
            onSaveDataset={handleSaveDataset}
          />
        </Suspense>
      )}

      {newNoteForm && (
        <NoteModal
          coordinates={newNoteForm.coordinates}
          onSave={handleSaveNote}
          onCancel={() => setNewNoteForm(null)}
        />
      )}

      {incidentNoteForm && (
        <IncidentNoteModal
          point={incidentNoteForm.point}
          onSave={handleSaveIncidentNote}
          onCancel={() => setIncidentNoteForm(null)}
        />
      )}
    </div>
  );
}

export default App;