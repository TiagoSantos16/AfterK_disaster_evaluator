import type { Feature, FeatureCollection, Geometry } from "geojson";

import { Blockage, RoadStatus, RoadUpdate } from "../types/dataset";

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

export const statusOn = (updates: RoadUpdate[], date: string): RoadStatus =>
  updates.filter((update) => update.date <= date).pop()?.status ?? "blocked";

export const withStatus = (
  roads: FeatureCollection | undefined,
  statusOf: (rank: number) => RoadStatus
): FeatureCollection | undefined =>
  roads && {
    ...roads,
    features: roads.features.map((feature) => ({
      ...feature,
      properties: { ...feature.properties, status: statusOf(Number(feature.properties?.rank)) },
    })),
  };

export const clearingProgress = (blockages: Blockage[]) => {
  const cleared = blockages.filter((blockage) => blockage.status === "cleared");
  return {
    cleared: cleared.length,
    total: blockages.length,
    reconnectedM: cleared.reduce((sum, blockage) => sum + blockage.cut_off_m, 0),
  };
};
