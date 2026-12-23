import { ZoneLayers } from "../types/dataset";

// Damage only shows from the storm on, and detections from the scene they were first seen in.
export const layersAsOf = (layers: ZoneLayers, date: string | null, eventDate: string | undefined): ZoneLayers => {
  if (!date || (eventDate && date < eventDate)) {
    return {};
  }
  const detected = layers.detectedDamage;
  return {
    ...layers,
    detectedDamage: detected && {
      ...detected,
      features: detected.features.filter((feature) => !feature.properties?.date || feature.properties.date <= date),
    },
  };
};
