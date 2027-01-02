import { describe, expect, it } from "vitest";

import { parseReports } from "./reports";

const NOW = new Date("2026-01-29T10:00:00Z");

describe("parseReports", () => {
  it("reads a CSV with semicolons and Portuguese decimals", () => {
    const csv = "lat;lon;category;severity;description\n39,74;-8,80;Fallen tree;high;Pine on N109\n39.75;;house;2;No lon";
    const { points, skipped } = parseReports(csv, "reports.csv", "leiria", NOW);
    expect(skipped).toBe(1);
    expect(points).toHaveLength(1);
    expect(points[0].geometry.coordinates).toEqual([-8.8, 39.74]);
    expect(points[0].properties).toMatchObject({ class: "fallen_tree", severity: 0.8, description: "Pine on N109" });
  });

  it("reads GeoJSON points and keeps resolved ones resolved", () => {
    const geojson = JSON.stringify({
      type: "FeatureCollection",
      features: [
        { type: "Feature", geometry: { type: "Point", coordinates: [-8.5, 39.6] }, properties: { type: "Poste caído", status: "Resolved" } },
        { type: "Feature", geometry: { type: "LineString", coordinates: [] }, properties: { type: "tree" } },
      ],
    });
    const { points } = parseReports(geojson, "reports.geojson", "ourem", NOW);
    expect(points).toHaveLength(1);
    expect(points[0].properties).toMatchObject({ class: "broken_light", status: "resolved", timestamp: NOW.toISOString() });
  });

  it("skips rows with an unknown category", () => {
    expect(parseReports("lat,lon,category\n39.7,-8.8,flood", "a.csv", "leiria", NOW).skipped).toBe(1);
  });
});
