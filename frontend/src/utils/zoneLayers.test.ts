import { describe, expect, it } from "vitest";
import type { FeatureCollection } from "geojson";

import { layersAsOf } from "./zoneLayers";

const polygon = (date: string) => ({
  type: "Feature" as const,
  properties: { date },
  geometry: { type: "Point" as const, coordinates: [0, 0] },
});

const detectedDamage: FeatureCollection = {
  type: "FeatureCollection",
  features: [polygon("2026-01-28"), polygon("2026-02-22")],
};

describe("layersAsOf", () => {
  it("hides everything before the storm", () => {
    expect(layersAsOf({ detectedDamage }, "2026-01-18", "2026-01-27")).toEqual({});
  });

  it("keeps only damage already seen on the date", () => {
    const layers = layersAsOf({ detectedDamage }, "2026-02-20", "2026-01-27");
    expect(layers.detectedDamage?.features).toHaveLength(1);
  });
});
