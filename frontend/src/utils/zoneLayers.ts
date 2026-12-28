import type { FeatureCollection } from "geojson";

import { ZoneLayers } from "../types/dataset";

const seenBy = (layer: FeatureCollection | undefined, date: string) =>
  layer && {
    ...layer,
    features: layer.features.filter((feature) => !feature.properties?.date || feature.properties.date <= date),
  };

// Damage only shows from the storm on, and detections from the scene they were first seen in.
export const layersAsOf = (layers: ZoneLayers, date: string | null, eventDate: string | undefined): ZoneLayers => {
  if (!date || (eventDate && date < eventDate)) {
    return {};
  }
  return {
    ...layers,
    detectedDamage: seenBy(layers.detectedDamage, date),
    clearedForest: seenBy(layers.clearedForest, date),
  };
};
