import { BitmapLayer, GeoJsonLayer, ScatterplotLayer, TextLayer } from "@deck.gl/layers";
import { TileLayer } from "@deck.gl/geo-layers";
import type { PickingInfo } from "@deck.gl/core";
import * as maplibregl from "maplibre-gl";
import type { Feature } from "geojson";

import { DamagePoint, IncidentAnnotation, MapNote, ZoneLayers } from "../types/dataset";
import { CategoryColors } from "../config/categoryColors";
import { CityConfig } from "../config/cities";
import { hexToRgba } from "../utils/damage";

export const CITY_OUTLINE_SOURCE_ID = "city-outlines-source";
export const CITY_OUTLINE_CASING_LAYER_ID = "city-outlines-casing-layer";
export const CITY_OUTLINE_LAYER_ID = "city-outlines-layer";
export const DAMAGE_POINT_LAYER_ID = "damage-point-layer";
const INACTIVE_OUTLINE_COLOR = "rgba(255, 255, 255, 0.85)";
const OUTLINE_CASING_COLOR = "rgba(4, 11, 19, 0.6)";

type Bounds = [number, number, number, number];

export const cityOutlineCollection = (cities: CityConfig[], activeCityId: string) => ({
  type: "FeatureCollection" as const,
  features: cities.map((city) => ({
    type: "Feature" as const,
    properties: {
      cityId: city.id,
      color: city.id === activeCityId ? city.accent : INACTIVE_OUTLINE_COLOR,
      width: city.id === activeCityId ? 2 : 1,
      casingColor: OUTLINE_CASING_COLOR,
      casingWidth: (city.id === activeCityId ? 2 : 1) + 1,
    },
    geometry: {
      type: "Polygon" as const,
      coordinates: [
        [
          [city.bbox[0], city.bbox[1]],
          [city.bbox[2], city.bbox[1]],
          [city.bbox[2], city.bbox[3]],
          [city.bbox[0], city.bbox[3]],
          [city.bbox[0], city.bbox[1]],
        ],
      ],
    },
  })),
});

const RESET_VIEW_ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>';

export class ResetViewControl implements maplibregl.IControl {
  constructor(
    private readonly center: [number, number],
    private readonly zoom: number,
  ) {}

  onAdd(map: maplibregl.Map): HTMLElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "reset-view-button";
    button.setAttribute("aria-label", "Reset map view to origin");
    button.title = "Reset view to origin";
    button.innerHTML = RESET_VIEW_ICON_SVG;
    button.addEventListener("click", () => {
      map.easeTo({ center: this.center, zoom: this.zoom, duration: 800, essential: true });
    });

    const container = document.createElement("div");
    container.className = "maplibregl-ctrl maplibregl-ctrl-group";
    container.appendChild(button);
    return container;
  }

  onRemove(): void {}
}

export const imageryLayers = (rawRasterUrl: string | undefined, bounds: Bounds) => {
  if (!rawRasterUrl) {
    return [];
  }

  if (!rawRasterUrl.includes("{z}")) {
    return [
      new BitmapLayer({
        id: "satellite-bitmap-layer",
        image: rawRasterUrl,
        bounds,
        opacity: 1,
        pickable: false,
      }),
    ];
  }

  return [
    new TileLayer({
      id: "satellite-tile-layer",
      data: rawRasterUrl,
      minZoom: 8,
      maxZoom: 18,
      renderSubLayers: (props) => {
        const image = props.data as HTMLImageElement | null;
        const tile = props.tile;
        if (!image || !tile?.bbox) return null;
        const b = tile.bbox as { west: number; south: number; east: number; north: number };
        return new BitmapLayer({
          id: `${props.id}-img`,
          image,
          bounds: [b.west, b.south, b.east, b.north],
          opacity: 1,
          pickable: false,
        });
      },
    }),
  ];
};

const ringLayer = (id: string, data: DamagePoint[], color: [number, number, number, number], width: number) =>
  new ScatterplotLayer<DamagePoint>({
    id,
    data,
    getPosition: (item) => item.geometry.coordinates,
    getRadius: 8,
    radiusUnits: "pixels",
    radiusMinPixels: 4,
    radiusMaxPixels: 14,
    filled: false,
    stroked: true,
    getLineColor: color,
    lineWidthUnits: "pixels",
    lineWidthMinPixels: width,
  });

type PointLayerOptions = {
  points: DamagePoint[];
  selectedPoint: DamagePoint | null;
  categoryColors: CategoryColors;
  annotations: Record<string, IncidentAnnotation>;
  onHover: (info: PickingInfo) => void;
  onSelect: (point: DamagePoint) => void;
};

export const damagePointLayers = ({ points, selectedPoint, categoryColors, annotations, onHover, onSelect }: PointLayerOptions) => [
  new ScatterplotLayer<DamagePoint>({
    id: DAMAGE_POINT_LAYER_ID,
    data: points,
    getPosition: (item) => item.geometry.coordinates,
    getFillColor: (item) => hexToRgba(categoryColors[item.properties.class], 220),
    getRadius: 5,
    radiusUnits: "pixels",
    radiusMinPixels: 3,
    radiusMaxPixels: 10,
    stroked: true,
    getLineColor: [255, 255, 255, 220],
    lineWidthUnits: "pixels",
    getLineWidth: 1.5,
    updateTriggers: {
      getFillColor: categoryColors,
    },
    pickable: true,
    onHover,
    onClick: (info) => {
      if (info.object) {
        onSelect(info.object);
      }
    },
  }),
  ringLayer(
    "priority-ring-layer",
    points.filter((point) => annotations[point.properties.id]?.priority),
    [242, 169, 59, 230],
    3
  ),
  ringLayer("selected-point-ring-layer", selectedPoint ? [selectedPoint] : [], [86, 200, 216, 245], 2),
];

const toNoteLabel = (note: MapNote) => {
  return note.text.trim().slice(0, 1).toUpperCase() || "N";
};

export const noteLayer = (mapNotes: MapNote[], onHover: (info: PickingInfo) => void, onSelect: (note: MapNote) => void) =>
  new TextLayer<MapNote>({
    id: "map-note-layer",
    data: mapNotes,
    getPosition: (note) => note.coordinates,
    getText: (note) => toNoteLabel(note),
    getSize: 20,
    sizeUnits: "pixels",
    getColor: [255, 255, 255, 255],
    getBackgroundColor: [37, 99, 235, 230],
    background: true,
    backgroundPadding: [6, 6, 6, 6],
    fontWeight: 700,
    pickable: true,
    onHover,
    onClick: (info) => {
      if (info.object) {
        onSelect(info.object);
      }
    },
  });

export const cityLabelLayer = (cities: CityConfig[]) =>
  new TextLayer<CityConfig>({
    id: "city-label-layer",
    data: cities,
    getPosition: (city) => [city.bbox[0], city.bbox[1]],
    getText: (city) => city.name,
    getColor: [233, 242, 248, 160],
    background: true,
    getBackgroundColor: [9, 22, 35, 160],
    getSize: 10,
    sizeUnits: "pixels",
    backgroundPadding: [3, 2, 3, 2],
    pickable: false,
    characterSet: "auto",
    getTextAnchor: "start" as const,
    getAlignmentBaseline: "bottom" as const,
  });

const SEVERITY_COLORS: Record<number, [number, number, number]> = {
  1: [250, 204, 21],
  2: [249, 115, 22],
  3: [220, 38, 38],
};

const ROAD_COLORS: Record<string, [number, number, number, number]> = {
  working: [59, 130, 246, 240],
  cleared: [34, 197, 94, 240],
};

export const zoneDamageLayers = (layers: ZoneLayers, onHover: (info: PickingInfo) => void) => [
  layers.forestDamage &&
    new GeoJsonLayer({
      id: "forest-damage-layer",
      data: layers.forestDamage,
      getFillColor: (feature: Feature) => [...SEVERITY_COLORS[feature.properties?.severity ?? 1], 120],
      stroked: false,
      pickable: true,
      onHover,
    }),
  layers.detectedDamage &&
    new GeoJsonLayer({
      id: "detected-damage-layer",
      data: layers.detectedDamage,
      getFillColor: (feature: Feature) => [34, 211, 238, feature.properties?.severity === 3 ? 120 : 50],
      getLineColor: [34, 211, 238, 230],
      lineWidthUnits: "pixels",
      getLineWidth: 1.5,
      pickable: true,
      onHover,
    }),
  layers.clearedForest &&
    new GeoJsonLayer({
      id: "cleared-forest-layer",
      data: layers.clearedForest,
      getFillColor: [234, 179, 8, 200],
      getLineColor: [234, 179, 8, 240],
      lineWidthUnits: "pixels",
      getLineWidth: 1,
      pickable: true,
      onHover,
    }),
  layers.cutOffStreets &&
    new GeoJsonLayer({
      id: "cut-off-streets-layer",
      data: layers.cutOffStreets,
      getLineColor: [168, 85, 247, 230],
      lineWidthUnits: "pixels",
      getLineWidth: 3,
    }),
  layers.blockedRoads &&
    new GeoJsonLayer({
      id: "blocked-roads-layer",
      data: layers.blockedRoads,
      getLineColor: (feature: Feature) =>
        ROAD_COLORS[feature.properties?.status] ??
        (feature.properties?.probability === "high" ? [220, 38, 38, 240] : [249, 115, 22, 220]),
      lineWidthUnits: "pixels",
      getLineWidth: (feature: Feature) => (feature.properties?.cut_off_m > 0 ? 5 : 2.5),
      pickable: true,
      onHover,
    }),
];

export const zoneDamageTooltip = (layerId: string | undefined, properties: Record<string, unknown>) => {
  if (layerId === "forest-damage-layer") {
    const severity = ["", "Low", "Moderate", "High"][Number(properties.severity)];
    return `${severity} forest damage (Copernicus EMSN233) | ${properties.forest}`;
  }
  if (layerId === "detected-damage-layer") {
    const severity = properties.severity === 3 ? "High" : "Moderate";
    return `${severity} damage detected from Sentinel-2 on ${properties.date} | ${properties.area_ha} ha`;
  }
  if (layerId === "cleared-forest-layer") {
    return `Cleared since the storm, first seen bare on ${properties.date} | ${properties.area_ha} ha`;
  }
  if (layerId === "blocked-roads-layer") {
    const cutOff = Number(properties.cut_off_m);
    const impact = cutOff > 0 ? ` | #${properties.rank}, cuts off ${cutOff} m of street` : "";
    const status = properties.status === "working" ? " | clearing" : properties.status === "cleared" ? " | cleared" : "";
    return `Possible blockage (${properties.probability})${impact}${status}`;
  }
  return null;
};
