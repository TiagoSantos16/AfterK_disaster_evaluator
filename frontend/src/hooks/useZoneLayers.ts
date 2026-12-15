import { useEffect, useState } from "react";
import type { FeatureCollection } from "geojson";

import { DetectionMetrics, OverlayKey, Overlays, ZoneLayers } from "../types/dataset";

const FILE_NAMES: Record<OverlayKey, string> = {
  forestDamage: "forest-damage",
  detectedDamage: "detected-damage",
};

const cache = new Map<string, Promise<FeatureCollection | null>>();

const loadLayer = (zoneId: string, name: string) => {
  const url = `layers/${zoneId}/${name}.geojson`;
  if (!cache.has(url)) {
    cache.set(
      url,
      fetch(url)
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null)
    );
  }
  return cache.get(url)!;
};

export function useZoneLayers(zoneId: string, overlays: Overlays) {
  const [layers, setLayers] = useState<ZoneLayers>({});
  const [metrics, setMetrics] = useState<DetectionMetrics | null>(null);

  useEffect(() => {
    setLayers({});
    setMetrics(null);
    fetch(`layers/${zoneId}/detection-metrics.json`)
      .then((response) => (response.ok ? response.json() : null))
      .then(setMetrics)
      .catch(() => setMetrics(null));
  }, [zoneId]);

  useEffect(() => {
    let cancelled = false;
    const wanted = (Object.keys(FILE_NAMES) as OverlayKey[]).filter((key) => overlays[key]);

    for (const key of wanted) {
      void loadLayer(zoneId, FILE_NAMES[key]).then((data) => {
        if (!cancelled && data) {
          setLayers((current) => ({ ...current, [key]: data }));
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [zoneId, overlays]);

  return { layers, metrics };
}
