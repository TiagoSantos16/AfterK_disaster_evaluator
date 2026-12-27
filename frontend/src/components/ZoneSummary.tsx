import { useMemo } from "react";
import { Download } from "lucide-react";

import { ZoneLayers } from "../types/dataset";
import { blockagesCsv, download, mergeLayers } from "../utils/export";
import { clearFirst } from "../utils/roads";
import { shortDate } from "../utils/timeline";

type ZoneSummaryProps = {
  zoneId: string;
  layers: ZoneLayers;
  history: Array<{ date: string; cutOffM: number }>;
  activeDate: string | null;
};

const hectares = (value: number) => `${Math.round(value).toLocaleString("en")} ha`;

function ZoneSummary({ zoneId, layers, history, activeDate }: ZoneSummaryProps) {
  const summary = useMemo(() => {
    const damage = layers.detectedDamage?.features ?? [];
    const blockages = clearFirst(layers.blockedRoads, Infinity);
    const area = (severity?: number) =>
      damage
        .filter((feature) => !severity || feature.properties?.severity === severity)
        .reduce((sum, feature) => sum + Number(feature.properties?.area_ha ?? 0), 0);
    const cleared = blockages.filter((item) => item.status === "cleared").length;
    return { damaged: area(), high: area(3), cleared, blockages };
  }, [layers]);

  const peak = Math.max(...history.map((item) => item.cutOffM), 1);
  const current = history.find((item) => item.date === activeDate);
  const suffix = `${zoneId}-${activeDate ?? "all"}`;

  return (
    <section className="control-group zone-summary" aria-label="Zone summary">
      <h2>Zone summary</h2>
      <div className="kpi-grid kpi-grid--compact">
        <article className="kpi-card">
          <span>Damaged forest</span>
          <strong>{hectares(summary.damaged)}</strong>
        </article>
        <article className="kpi-card">
          <span>High severity</span>
          <strong>{hectares(summary.high)}</strong>
        </article>
        <article className="kpi-card">
          <span>Priority roads cleared</span>
          <strong>
            {summary.cleared} / {summary.blockages.length}
          </strong>
        </article>
        <article className="kpi-card">
          <span>Street cut off</span>
          <strong>{((current?.cutOffM ?? 0) / 1000).toFixed(1)} km</strong>
        </article>
      </div>
      {summary.damaged === 0 && <p className="field-hint">No forest damage detected up to this date.</p>}

      <p className="summary-chart-label">Street cut off on each date</p>
      <div className="summary-chart">
        {history.map((item, index) => (
          <div
            key={item.date}
            className={`summary-bar ${item.date === activeDate ? "is-active" : ""}`}
            title={`${item.date}: ${(item.cutOffM / 1000).toFixed(1)} km`}
          >
            <span style={{ height: `${(item.cutOffM / peak) * 100}%` }} />
            {/* Only the ends and the selected date are labelled, so many dates still fit. */}
            {(index === 0 || index === history.length - 1 || item.date === activeDate) && (
              <small>{shortDate(item.date)}</small>
            )}
          </div>
        ))}
      </div>

      <div className="summary-export">
        <button
          type="button"
          onClick={() =>
            download(`blockages-${suffix}.csv`, blockagesCsv(summary.blockages), "text/csv")
          }
        >
          <Download size={13} /> CSV
        </button>
        <button
          type="button"
          onClick={() =>
            download(
              `damage-${suffix}.geojson`,
              JSON.stringify(mergeLayers(layers.blockedRoads, layers.detectedDamage)),
              "application/geo+json"
            )
          }
        >
          <Download size={13} /> GeoJSON
        </button>
      </div>
    </section>
  );
}

export default ZoneSummary;
