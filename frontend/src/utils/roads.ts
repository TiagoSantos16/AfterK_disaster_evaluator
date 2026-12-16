import type { Feature, FeatureCollection, Geometry } from "geojson";

import { Blockage } from "../types/dataset";

export type RankedBlockage = Blockage & { center: [number, number] };

const firstPoint = (geometry: Geometry): [number, number] | null => {
  if (geometry.type === "LineString") {
    return geometry.coordinates[0] as [number, number];
  }
  if (geometry.type === "MultiLineString") {
    return geometry.coordinates[0][0] as [number, number];
  }
  return null;
};

export const clearFirst = (roads: FeatureCollection | undefined, limit = 5): RankedBlockage[] => {
  if (!roads) {
    return [];
  }

  return roads.features
    .filter((feature: Feature) => Number(feature.properties?.cut_off_m) > 0 && feature.geometry)
    .map((feature) => ({ ...(feature.properties as Blockage), center: firstPoint(feature.geometry)! }))
    .filter((blockage) => blockage.center)
    .sort((left, right) => left.rank - right.rank)
    .slice(0, limit);
};
