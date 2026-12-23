import { useMemo } from "react";
import type { FeatureCollection } from "geojson";
import { CheckCircle2, ChevronLeft, ChevronRight, Globe2, Route } from "lucide-react";

import {
  BasemapMode,
  CitySatelliteSource,
  DatasetConfig,
  DamageClass,
  DamagePoint,
  DetectionMetrics,
  IncidentAnnotation,
  MapNote,
  OverlayKey,
  Overlays,
  RoadStatus,
  TimelineStatus,
} from "../types/dataset";
import { CategoryColors } from "../config/categoryColors";
import { SOURCE_LABELS, isDemoSourceAvailable } from "../config/cities";
import { clearFirst, clearingProgress } from "../utils/roads";

type SidebarProps = {
  datasets: DatasetConfig[];
  activeDataset: DatasetConfig;
  basemapMode: BasemapMode;
  activeFilters: Record<DamageClass, boolean>;
  points: DamagePoint[];
  mapNotes: MapNote[];
  selectedPoint: DamagePoint | null;
  incidentAnnotations: Record<string, IncidentAnnotation>;
  collapsed: boolean;
  categoryColors: CategoryColors;
  timelineStatus: TimelineStatus;
  onToggleCollapse: () => void;
  onDatasetChange: (datasetId: string) => void;
  onBasemapChange: (mode: BasemapMode) => void;
  onToggleFilter: (damageClass: DamageClass) => void;
  onCategoryColorChange: (damageClass: DamageClass, color: string) => void;
  source: CitySatelliteSource;
  onSourceChange: (source: CitySatelliteSource) => void;
  demoMode: boolean;
  activeCityId: string;
  onCitySelect: (id: string) => void;
  showPoints: boolean;
  onShowPointsToggle: (enabled: boolean) => void;
  overlays: Overlays;
  onToggleOverlay: (key: OverlayKey) => void;
  blockedRoads?: FeatureCollection;
  detectionMetrics: DetectionMetrics | null;
  onFocus: (center: [number, number]) => void;
  onRoadStatus: (rank: number, status: RoadStatus) => void;
};

const NEXT_STATUS: Record<RoadStatus, RoadStatus> = { blocked: "working", working: "cleared", cleared: "blocked" };
const STATUS_LABELS: Record<RoadStatus, string> = { blocked: "Blocked", working: "Clearing", cleared: "Cleared" };

const filterLabels: Array<{ key: DamageClass; label: string }> = [
  { key: "fallen_tree", label: "Fallen Trees" },
  { key: "damaged_house", label: "Damaged Houses" },
  { key: "broken_light", label: "Broken Street Lights" },
];

const overlayLabels: Array<{ key: OverlayKey; label: string }> = [
  { key: "forestDamage", label: "Forest damage (Copernicus)" },
  { key: "detectedDamage", label: "Detected from Sentinel-2" },
  { key: "blockedRoads", label: "Blocked roads" },
];

const toggleStyle = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  padding: "10px",
  marginTop: "12px",
  width: "100%",
  justifyContent: "center",
  border: "1px solid var(--hairline)",
  backgroundColor: "var(--panel-bg)",
  cursor: "pointer",
};

const percent = (value: number) => `${Math.round(value * 100)}%`;

const basemapLabels: Array<{ key: BasemapMode; label: string; description: string }> = [
  { key: "satellite", label: "Satellite", description: "Raw imagery" },
  { key: "map", label: "Map", description: "Street / vector map" },
  { key: "osm", label: "OSM Segmentation", description: "Semantic OSM mask" },
];

function Sidebar({
  datasets,
  activeDataset,
  basemapMode,
  activeFilters,
  points,
  mapNotes,
  selectedPoint,
  incidentAnnotations,
  collapsed,
  categoryColors,
  timelineStatus,
  onToggleCollapse,
  onDatasetChange,
  onBasemapChange,
  onToggleFilter,
  onCategoryColorChange,
  source,
  onSourceChange,
  demoMode,
  activeCityId,
  onCitySelect,
  showPoints,
  onShowPointsToggle,
  overlays,
  onToggleOverlay,
  blockedRoads,
  detectionMetrics,
  onFocus,
  onRoadStatus,
}: SidebarProps) {
  const metrics = useMemo(() => {
    const total = points.length;
    const highSeverity = points.filter((point) => point.properties.severity >= 0.7).length;
    const resolved = points.filter((point) => point.properties.status === "resolved").length;
    const active = total - resolved;

    return { total, highSeverity, resolved, active, notes: mapNotes.length };
  }, [points, mapNotes]);

  const ranked = useMemo(() => clearFirst(blockedRoads, Infinity), [blockedRoads]);
  const progress = clearingProgress(ranked);
  // Cleared roads stay listed under the next five, so a mistake can be undone.
  const priorities = [
    ...ranked.filter((item) => item.status !== "cleared").slice(0, 5),
    ...ranked.filter((item) => item.status === "cleared"),
  ];

  return (
    <aside className={`control-panel ${collapsed ? "is-collapsed" : ""}`} aria-label="Disaster dashboard controls">
      <div className="panel-scroll">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Municipal damage assessment</p>
            <h1>Disaster Impact Dashboard</h1>
            <p className="subtitle">{activeDataset.city}</p>
          </div>
          <button type="button" className="icon-button" onClick={onToggleCollapse} aria-label="Collapse sidebar">
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>
        <p className="subtitle panel-source">Data source: {SOURCE_LABELS[source]}</p>
        <p className="subtitle panel-source">
          {timelineStatus === "live"
            ? "Timeline: live satellite captures"
            : timelineStatus === "loading"
              ? "Timeline: loading…"
              : "Timeline: offline fallback"}
        </p>

<section className="control-group">
          <h2>
            <Globe2 size={14} /> Source
          </h2>
          <select
            className="field"
            value={source}
            onChange={(e) => onSourceChange(e.target.value as CitySatelliteSource)}
          >
            <option value="sentinel-2-rgb">Copernicus Sentinel-2 RGB</option>
            <option value="sentinel-2-swir">Copernicus Sentinel-2 SWIR</option>
            <option value="sentinel-2-cir">Copernicus Sentinel-2 CIR</option>
            <option value="sentinel-2-ndvi">Copernicus Sentinel-2 NDVI</option>
            <option value="esri">Esri World Imagery</option>
          </select>
          {demoMode && !isDemoSourceAvailable(source) && (
            <p className="field-hint">
              {SOURCE_LABELS[source]} is not included in this hosted demo. Clone the repo and run it locally to see it.
            </p>
          )}
        </section>

        <section className="control-group">
          <h2>
            <Globe2 size={14} /> Basemap
          </h2>
          <div className="mode-switcher" role="group" aria-label="Basemap switcher">
            {basemapLabels.map((mode) => (
              <button
                key={mode.key}
                type="button"
                className={`mode-button ${basemapMode === mode.key ? "is-active" : ""}`}
                onClick={() => onBasemapChange(mode.key)}
              >
                <span>{mode.label}</span>
                <small>{mode.description}</small>
              </button>
))}
          </div>
        </section>

        <section className="control-group">
          <h2>
            <Globe2 size={14} /> Overlays
          </h2>
          <button
            type="button"
            className={`toggle-button ${showPoints ? "is-on" : "is-off"}`}
            onClick={() => onShowPointsToggle(!showPoints)}
            aria-pressed={showPoints}
            style={toggleStyle}
          >
            <span className={`toggle-dot ${showPoints ? "is-on" : "is-off"}`} />
            Damage points: {showPoints ? "ON" : "OFF"}
          </button>
          {overlayLabels.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`toggle-button ${overlays[item.key] ? "is-on" : "is-off"}`}
              onClick={() => onToggleOverlay(item.key)}
              aria-pressed={overlays[item.key]}
              style={toggleStyle}
            >
              <span className={`toggle-dot ${overlays[item.key] ? "is-on" : "is-off"}`} />
              {item.label}
            </button>
          ))}
          {overlays.detectedDamage && detectionMetrics && (
            <p className="field-hint">
              Sentinel-2 {detectionMetrics.pre} vs scenes up to {detectionMetrics.post}. Against Copernicus:{" "}
              {percent(detectionMetrics.precision)} precision, {percent(detectionMetrics.recall)} recall.
            </p>
          )}
        </section>

        {ranked.length > 0 && (
          <section className="control-group">
            <h2>
              <Route size={14} /> Clear first
            </h2>
            <p className="field-hint">
              {progress.cleared} of {progress.total} cleared, {progress.reconnectedM} m of street reconnected.
            </p>
            <ol className="priority-list">
              {priorities.map((item) => (
                <li key={item.rank}>
                  <button type="button" onClick={() => onFocus(item.center)}>
                    <strong>#{item.rank}</strong> {item.cut_off_m} m of street cut off
                    <small>
                      {item.length_m} m to clear, {item.probability} probability
                    </small>
                  </button>
                  <button
                    type="button"
                    className={`road-status is-${item.status}`}
                    onClick={() => onRoadStatus(item.rank, NEXT_STATUS[item.status])}
                  >
                    {STATUS_LABELS[item.status]}
                  </button>
                </li>
              ))}
            </ol>
          </section>
        )}

        <section className="control-group">
          <h2>Category Filters</h2>
          {filterLabels.map((item) => (
            <div className="filter-item" key={item.key}>
              <label className="filter-label">
                <input
                  type="checkbox"
                  checked={activeFilters[item.key]}
                  onChange={() => onToggleFilter(item.key)}
                />
                <span>{item.label}</span>
              </label>
              <input
                type="color"
                className="filter-swatch"
                value={categoryColors[item.key]}
                title={`${item.label} color`}
                aria-label={`${item.label} color`}
                onChange={(event) => onCategoryColorChange(item.key, event.target.value)}
              />
            </div>
          ))}
        </section>

        <section className="kpi-grid kpi-grid--compact" aria-label="Key metrics">
          <article className="kpi-card">
            <span>Total Incidents</span>
            <strong>{metrics.total}</strong>
          </article>
          <article className="kpi-card">
            <span>High Severity</span>
            <strong>{metrics.highSeverity}</strong>
          </article>
          <article className="kpi-card">
            <span>Resolved / Active</span>
            <strong>
              {metrics.resolved} / {metrics.active}
            </strong>
          </article>
          <article className="kpi-card">
            <span>Notes</span>
            <strong>{metrics.notes}</strong>
          </article>
        </section>

        {selectedPoint && (
          <section className="selection-card" aria-label="Selected incident">
            <h2>
              <CheckCircle2 size={14} /> Selected Incident
            </h2>
            <p>ID: {selectedPoint.properties.id}</p>
            <p>Class: {selectedPoint.properties.class}</p>
            <p>Severity: {selectedPoint.properties.severity.toFixed(2)}</p>
            <p>Status: {selectedPoint.properties.status}</p>
            {incidentAnnotations[selectedPoint.properties.id]?.priority && (
              <p className="priority-badge">Priority</p>
            )}
            {incidentAnnotations[selectedPoint.properties.id]?.notes.length ? (
              <div className="incident-notes">
                <h3>Notes</h3>
                <ul>
                  {incidentAnnotations[selectedPoint.properties.id].notes.map((note) => (
                    <li key={note.id}>
                      <p>{note.text}</p>
                      <small>{note.timestamp}</small>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        )}
      </div>
    </aside>
  );
}

export default Sidebar;