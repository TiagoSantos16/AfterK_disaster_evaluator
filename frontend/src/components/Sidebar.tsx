import { useMemo } from "react";
import type { FeatureCollection } from "geojson";
import { ChevronLeft, ChevronRight, Upload } from "lucide-react";

import {
  BasemapMode,
  CitySatelliteSource,
  DamageClass,
  DamagePoint,
  ClearingMetrics,
  DetectionMetrics,
  IncidentAnnotation,
  MapNote,
  OverlayKey,
  Overlays,
  RoadStatus,
  ZoneLayers,
} from "../types/dataset";
import { SOURCE_LABELS, findCity, isDemoSourceAvailable } from "../config/cities";
import { clearFirst, clearingProgress } from "../utils/roads";
import ZoneSummary from "./ZoneSummary";

type SidebarProps = {
  basemapMode: BasemapMode;
  activeFilters: Record<DamageClass, boolean>;
  points: DamagePoint[];
  mapNotes: MapNote[];
  selectedPoint: DamagePoint | null;
  incidentAnnotations: Record<string, IncidentAnnotation>;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onBasemapChange: (mode: BasemapMode) => void;
  onToggleFilter: (damageClass: DamageClass) => void;
  onImportReports: (file: File) => void;
  importMessage: string | null;
  onReportStatus: (point: DamagePoint, status: DamagePoint["properties"]["status"]) => void;
  reportsShared: boolean;
  source: CitySatelliteSource;
  onSourceChange: (source: CitySatelliteSource) => void;
  demoMode: boolean;
  activeCityId: string;
  showPoints: boolean;
  onShowPointsToggle: (enabled: boolean) => void;
  overlays: Overlays;
  onToggleOverlay: (key: OverlayKey) => void;
  blockedRoads?: FeatureCollection;
  detectionMetrics: DetectionMetrics | null;
  clearingMetrics: ClearingMetrics | null;
  onFocus: (center: [number, number]) => void;
  onRoadStatus: (rank: number, status: RoadStatus) => void;
  zoneLayers: ZoneLayers;
  cutOffHistory: Array<{ date: string; cutOffM: number; clearedHa: number }>;
  activeDate: string | null;
  roadsShared: boolean;
};

const NEXT_STATUS: Record<RoadStatus, RoadStatus> = { blocked: "working", working: "cleared", cleared: "blocked" };
const STATUS_LABELS: Record<RoadStatus, string> = { blocked: "Blocked", working: "Clearing", cleared: "Cleared" };

const filterLabels: Array<{ key: DamageClass; label: string }> = [
  { key: "fallen_tree", label: "Fallen trees" },
  { key: "damaged_house", label: "Damaged houses" },
  { key: "broken_light", label: "Power and street lights" },
];

const overlayLabels: Array<{ key: OverlayKey; label: string }> = [
  { key: "forestDamage", label: "Forest damage (Copernicus)" },
  { key: "detectedDamage", label: "Detected from Sentinel-2" },
  { key: "clearedForest", label: "Cleared forest" },
  { key: "blockedRoads", label: "Blocked roads" },
];

const CLASS_LABELS: Record<DamageClass, string> = Object.fromEntries(
  filterLabels.map((item) => [item.key, item.label.replace(/s$/, "")])
) as Record<DamageClass, string>;

const severityLabel = (severity: number) => (severity >= 0.7 ? "High" : severity >= 0.45 ? "Moderate" : "Low");

const percent = (value: number) => `${Math.round(value * 100)}%`;

const basemapLabels: Array<{ key: BasemapMode; label: string }> = [
  { key: "satellite", label: "Satellite" },
  { key: "map", label: "Streets" },
  { key: "osm", label: "Land use" },
];

function Sidebar({
  basemapMode,
  activeFilters,
  points,
  mapNotes,
  selectedPoint,
  incidentAnnotations,
  collapsed,
  onToggleCollapse,
  onBasemapChange,
  onToggleFilter,
  onImportReports,
  importMessage,
  onReportStatus,
  reportsShared,
  source,
  onSourceChange,
  demoMode,
  activeCityId,
  showPoints,
  onShowPointsToggle,
  overlays,
  onToggleOverlay,
  blockedRoads,
  detectionMetrics,
  clearingMetrics,
  onFocus,
  onRoadStatus,
  zoneLayers,
  cutOffHistory,
  activeDate,
  roadsShared,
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
          <h1>AfterK</h1>
          <button type="button" className="icon-button" onClick={onToggleCollapse} aria-label="Collapse sidebar">
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>

        <ZoneSummary zoneId={activeCityId} layers={zoneLayers} history={cutOffHistory} activeDate={activeDate} />

        {ranked.length > 0 && (
          <section className="control-group">
            <h2>Clear first</h2>
            <p className="field-hint">
              {progress.cleared} of {progress.total} cleared, {progress.reconnectedM} m of street reconnected.{" "}
              {roadsShared ? "Progress is shared with everyone on this server." : "Progress is saved in this browser."}
            </p>
            <ol className="priority-list">
              {priorities.map((item) => (
                <li key={item.rank}>
                  <button type="button" onClick={() => onFocus(item.center)}>
                    <span>
                      <strong>#{item.rank}</strong> {item.cut_off_m} m of street cut off
                    </span>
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
          <h2>Layers</h2>
          {overlayLabels.map((item) => (
            <button
              key={item.key}
              type="button"
              className="layer-toggle"
              onClick={() => onToggleOverlay(item.key)}
              aria-pressed={overlays[item.key]}
            >
              <span className={`toggle-dot ${overlays[item.key] ? "is-on" : "is-off"}`} />
              {item.label}
            </button>
          ))}
          {overlays.detectedDamage && detectionMetrics && (
            <p className="field-hint">
              Sentinel-2 up to {detectionMetrics.post}, model trained on Leiria. Against Copernicus:{" "}
              {percent(detectionMetrics.precision)} precision, {percent(detectionMetrics.recall)} recall.
            </p>
          )}
          {overlays.clearedForest && clearingMetrics && (
            <p className="field-hint">
              By {clearingMetrics.until}, {percent(clearingMetrics.damaged)} of the damaged forest is bare. The same test
              finds {percent(clearingMetrics.intact)} of intact forest nearby, from normal logging or misreads.
              {clearingMetrics.damaged < 2 * clearingMetrics.intact && " The two are close here, so read it as a rough trend."}
            </p>
          )}
          <button
            type="button"
            className="layer-toggle"
            onClick={() => onShowPointsToggle(!showPoints)}
            aria-pressed={showPoints}
          >
            <span className={`toggle-dot ${showPoints ? "is-on" : "is-off"}`} />
            Field reports
          </button>
          {showPoints && (
            <div className="field-reports">
              {filterLabels.map((item) => (
                <label className="filter-label" key={item.key}>
                  <input type="checkbox" checked={activeFilters[item.key]} onChange={() => onToggleFilter(item.key)} />
                  <span>{item.label}</span>
                </label>
              ))}
              <p className="field-hint">
                {findCity(activeCityId)?.reportsSource ?? "Demo reports"}. {metrics.active} open, {metrics.resolved} resolved,{" "}
                {metrics.highSeverity} high severity.
              </p>
              <label className="import-button">
                <Upload size={13} /> Import reports
                <input
                  type="file"
                  accept=".csv,.geojson,.json"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      onImportReports(file);
                    }
                    event.target.value = "";
                  }}
                />
              </label>
              <p className="field-hint">
                {importMessage ??
                  `CSV with lat, lon and category columns, or GeoJSON points. ${
                    reportsShared ? "Imports are shared with everyone on this server." : "Imports are saved in this browser."
                  }`}
              </p>
            </div>
          )}
        </section>

        <section className="control-group">
          <h2>Imagery</h2>
          <select
            className="field"
            value={source}
            aria-label="Imagery source"
            onChange={(e) => onSourceChange(e.target.value as CitySatelliteSource)}
          >
            <option value="sentinel-2-rgb">Sentinel-2 true colour</option>
            <option value="sentinel-2-swir">Sentinel-2 SWIR</option>
            <option value="sentinel-2-cir">Sentinel-2 colour infrared</option>
            <option value="sentinel-2-ndvi">Sentinel-2 NDVI</option>
            <option value="esri">Esri World Imagery</option>
          </select>
          {demoMode && !isDemoSourceAvailable(source) && (
            <p className="field-hint is-warning">
              {SOURCE_LABELS[source]} is not included in this hosted demo. Clone the repo and run it locally to see it.
            </p>
          )}
          <div className="mode-switcher" role="group" aria-label="Basemap">
            {basemapLabels.map((mode) => (
              <button
                key={mode.key}
                type="button"
                className={`mode-button ${basemapMode === mode.key ? "is-active" : ""}`}
                onClick={() => onBasemapChange(mode.key)}
                aria-pressed={basemapMode === mode.key}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </section>

        {selectedPoint && (
          <section className="selection-card" aria-label="Selected report">
            <h2>{CLASS_LABELS[selectedPoint.properties.class]}</h2>
            <p>{selectedPoint.properties.description}</p>
            <p className="field-hint">
              {severityLabel(selectedPoint.properties.severity)} severity, reported {selectedPoint.properties.timestamp.slice(0, 10)}
            </p>
            {incidentAnnotations[selectedPoint.properties.id]?.priority && <p className="priority-badge">Priority</p>}
            <button
              type="button"
              className={`status-button is-${selectedPoint.properties.status === "resolved" ? "cleared" : "blocked"}`}
              onClick={() =>
                onReportStatus(selectedPoint, selectedPoint.properties.status === "resolved" ? "active" : "resolved")
              }
            >
              {selectedPoint.properties.status === "resolved" ? "Resolved, reopen" : "Mark resolved"}
            </button>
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