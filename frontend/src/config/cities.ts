import { CitySatelliteSource, DamagePoint } from "../types/dataset";
import marinhaGrande from "../../../data/demo/marinha-grande.geojson?raw";
import leiria from "../../../data/demo/leiria.geojson?raw";
import ourem from "../../../data/reports/ourem.geojson?raw";
import captureDates from "../../../data/capture-dates.json";

export const isSentinelSource = (s: CitySatelliteSource): boolean => s.startsWith("sentinel-2");

export const DEMO_AVAILABLE_SOURCES: ReadonlySet<CitySatelliteSource> = new Set([
  "sentinel-2-rgb",
  "sentinel-2-ndvi",
  "esri",
]);

export const isDemoSourceAvailable = (s: CitySatelliteSource): boolean => DEMO_AVAILABLE_SOURCES.has(s);

export type CityConfig = {
  id: string;
  name: string;
  center: [number, number];
  zoom: number;
  bbox: [number, number, number, number];
  satelliteSource: CitySatelliteSource;
  accent: string;
  defaultPoints: DamagePoint[];
  reportsSource?: string;
  captureDates: readonly string[];
};

export const SOURCE_LABELS: Record<CitySatelliteSource, string> = {
  "sentinel-2-rgb": "Copernicus Sentinel-2 RGB",
  "sentinel-2-swir": "Copernicus Sentinel-2 SWIR",
  "sentinel-2-cir": "Copernicus Sentinel-2 CIR",
  "sentinel-2-ndvi": "Copernicus Sentinel-2 NDVI",
  "esri": "Esri World Imagery",
};

const loadPoints = (geojson: string): DamagePoint[] => JSON.parse(geojson).features;

export const cities: CityConfig[] = [
  {
    id: "marinha-grande",
    name: "Marinha Grande",
    center: [-8.9315, 39.7495],
    zoom: 12.6,
    bbox: [-9.05, 39.71, -8.88165, 39.79],
    satelliteSource: "sentinel-2-rgb",
    accent: "#F59E0B",
    defaultPoints: loadPoints(marinhaGrande),
    captureDates: captureDates["marinha-grande"],
  },
  {
    id: "leiria",
    name: "Leiria",
    center: [-8.8071, 39.7436],
    zoom: 12.2,
    bbox: [-8.91138, 39.668, -8.689, 39.812],
    satelliteSource: "sentinel-2-rgb",
    accent: "#06B6D4",
    defaultPoints: loadPoints(leiria),
    captureDates: captureDates.leiria,
  },
  {
    id: "ourem",
    name: "Ourém",
    center: [-8.57489, 39.657015],
    zoom: 12.2,
    bbox: [-8.60296, 39.63896, -8.54682, 39.67507],
    satelliteSource: "sentinel-2-rgb",
    accent: "#D946EF",
    defaultPoints: loadPoints(ourem),
    reportsSource: "Copernicus EMSN234 drone survey, 29 to 31 March",
    // Ourém sits on a different Sentinel-2 orbit, so it was not imaged on the shared dates.
    captureDates: captureDates.ourem,
  },
];

export const findCity = (id: string): CityConfig | undefined => cities.find((city) => city.id === id);