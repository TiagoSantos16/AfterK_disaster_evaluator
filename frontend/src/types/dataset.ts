import type { FeatureCollection } from "geojson";

export type DamageClass =
  | "fallen_tree"
  | "damaged_house"
  | "broken_light";

export type BasemapMode = "map" | "satellite" | "osm";

export type CitySatelliteSource = "sentinel-2-rgb" | "sentinel-2-swir" | "sentinel-2-cir" | "sentinel-2-ndvi" | "esri";

export interface DatasetVariant {
  id: string;
  label: string;
  date: string;
  rawRasterUrl?: string;
  bounds?: [number, number, number, number];
}

export interface TimelineWindow {
  start: string;
  eventDate: string;
  end: string;
}

export type TimelineStatus = "loading" | "live" | "fallback";

export interface TimelineScene {
  date: string;
  captureDate: string;
  cloudCover: number | null;
  tileUrlTemplate: string;
  itemId: string;
}

export interface TimelineResponse {
  dataset_id: string;
  window: TimelineWindow | null;
  scenes: TimelineScene[];
}

export type TimelineStop = {
  key: string;
  date: string;
  label: string;
};

export interface DamagePoint {
  type: "Feature";
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
  properties: {
    id: string;
    class: DamageClass;
    severity: number;
    status: "active" | "resolved";
    description: string;
    timestamp: string;
  };
}

export interface DatasetConfig {
  id: string;
  name: string;
  city: string;
  coordinates: [number, number];
  zoom: number;
  description: string;
  rawRasterUrl?: string;
  variants: DatasetVariant[];
  defaultVariantId: string;
  bounds?: [number, number, number, number];
  timeline?: TimelineWindow;
}

export interface MapNote {
  id: string;
  coordinates: [number, number];
  text: string;
  timestamp: string;
}

export interface IncidentNote {
  id: string;
  text: string;
  timestamp: string;
}

export type IncidentAnnotation = {
  priority: boolean;
  notes: IncidentNote[];
};
export type OverlayKey = "forestDamage" | "detectedDamage" | "clearedForest" | "blockedRoads";
export type Overlays = Record<OverlayKey, boolean>;

export type ZoneLayers = Partial<
  Record<"forestDamage" | "detectedDamage" | "clearedForest" | "blockedRoads" | "cutOffStreets", FeatureCollection>
>;

export interface DetectionMetrics {
  pre: string;
  post: string;
  precision: number;
  recall: number;
  f1: number;
}

export interface ClearingMetrics {
  until: string;
  damaged: number;
  intact: number;
}

export interface Blockage {
  rank: number;
  cut_off_m: number;
  length_m: number;
  probability: "high" | "medium";
  status: RoadStatus;
}

export type RoadStatus = "blocked" | "working" | "cleared";
export type RoadUpdate = { status: RoadStatus; date: string };
