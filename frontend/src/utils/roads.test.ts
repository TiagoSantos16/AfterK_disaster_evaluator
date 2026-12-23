import { describe, expect, it } from "vitest";
import type { FeatureCollection } from "geojson";

import { clearFirst, clearingProgress, statusOn } from "./roads";

const road = (rank: number, cutOff: number, coordinates: number[][]) => ({
  type: "Feature" as const,
  properties: { rank, cut_off_m: cutOff, length_m: 100, probability: "high" },
  geometry: { type: "LineString" as const, coordinates },
});

describe("clearFirst", () => {
  it("returns blockages that cut off streets, ordered by rank", () => {
    const roads: FeatureCollection = {
      type: "FeatureCollection",
      features: [
        road(3, 120, [[-8.9, 39.7], [-8.91, 39.71]]),
        road(1, 500, [[-8.8, 39.6], [-8.81, 39.61]]),
        road(2, 0, [[-8.7, 39.5], [-8.71, 39.51]]),
      ],
    };

    const ranked = clearFirst(roads);
    expect(ranked.map((item) => item.rank)).toEqual([1, 3]);
    expect(ranked[0].center).toEqual([-8.8, 39.6]);
  });

  it("handles a missing layer and caps the list", () => {
    expect(clearFirst(undefined)).toEqual([]);

    const roads: FeatureCollection = {
      type: "FeatureCollection",
      features: Array.from({ length: 8 }, (_, index) => road(index + 1, 50, [[0, 0], [1, 1]])),
    };
    expect(clearFirst(roads, 5)).toHaveLength(5);
  });
});

describe("statusOn", () => {
  const updates = [
    { status: "working" as const, date: "2026-01-28" },
    { status: "cleared" as const, date: "2026-02-20" },
  ];

  it("uses the last update up to the date", () => {
    expect(statusOn(updates, "2026-01-18")).toBe("blocked");
    expect(statusOn(updates, "2026-02-01")).toBe("working");
    expect(statusOn(updates, "2026-03-17")).toBe("cleared");
  });
});

describe("clearingProgress", () => {
  it("sums the street reconnected by cleared blockages", () => {
    const progress = clearingProgress([
      { rank: 1, cut_off_m: 500, length_m: 10, probability: "high", status: "cleared" },
      { rank: 2, cut_off_m: 200, length_m: 10, probability: "high", status: "working" },
    ]);
    expect(progress).toEqual({ cleared: 1, total: 2, reconnectedM: 500 });
  });
});
