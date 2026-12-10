import { DatasetConfig } from "../types/dataset";

export const datasets: DatasetConfig[] = [
  {
    id: "marinha-grande-storm",
    name: "Default",
    city: "Leiria, Portugal",
    coordinates: [-8.9315, 39.7495],
    zoom: 13,
    description: "Windstorm aftermath with power and housing damage near industrial and residential blocks.",
    rawRasterUrl: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    bounds: [-9.051361, 39.717751, -8.76709, 39.783213],
    timeline: { start: "2026-01-18", eventDate: "2026-01-27", end: "2026-03-17" },
    variants: [
      {
        id: "pre-storm-2026-01-18",
        label: "Pre-storm",
        date: "2026-01-18",
        rawRasterUrl: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        bounds: [-9.051361, 39.717751, -8.76709, 39.783213],
      },
      {
        id: "post-storm-2026-02-20",
        label: "Post-storm",
        date: "2026-02-20",
        rawRasterUrl: "https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png",
        bounds: [-9.051361, 39.717751, -8.76709, 39.783213],
      },
    ],
    defaultVariantId: "post-storm-2026-02-20",
  },
];

export const getDefaultDataset = (): DatasetConfig => datasets[0];