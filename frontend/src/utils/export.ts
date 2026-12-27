import type { FeatureCollection } from "geojson";

import { RankedBlockage } from "./roads";

export const blockagesCsv = (blockages: RankedBlockage[]): string => {
  const header = "rank,status,cut_off_m,length_m,probability,lon,lat";
  const rows = blockages.map((item) =>
    [item.rank, item.status, item.cut_off_m, item.length_m, item.probability, ...item.center].join(",")
  );
  return [header, ...rows].join("\n") + "\n";
};

export const mergeLayers = (...layers: Array<FeatureCollection | undefined>): FeatureCollection => ({
  type: "FeatureCollection",
  features: layers.flatMap((layer) => layer?.features ?? []),
});

export const download = (fileName: string, content: string, type: string) => {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
};
