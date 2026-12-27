import { describe, expect, it } from "vitest";

import { blockagesCsv, mergeLayers } from "./export";

describe("blockagesCsv", () => {
  it("writes one row per blockage", () => {
    const csv = blockagesCsv([
      { rank: 1, status: "cleared", cut_off_m: 500, length_m: 80, probability: "high", center: [-8.8, 39.7] },
    ]);
    expect(csv).toBe("rank,status,cut_off_m,length_m,probability,lon,lat\n1,cleared,500,80,high,-8.8,39.7\n");
  });
});

describe("mergeLayers", () => {
  it("skips missing layers", () => {
    const point = { type: "Feature" as const, properties: {}, geometry: { type: "Point" as const, coordinates: [0, 0] } };
    const merged = mergeLayers({ type: "FeatureCollection", features: [point] }, undefined);
    expect(merged.features).toHaveLength(1);
  });
});
