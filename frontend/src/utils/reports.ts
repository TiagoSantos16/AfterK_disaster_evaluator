import { DamageClass, DamagePoint } from "../types/dataset";

const CATEGORIES: Array<[RegExp, DamageClass]> = [
  [/tree|árvore|arvore/i, "fallen_tree"],
  [/house|building|roof|casa|edif|telhado/i, "damaged_house"],
  [/light|power|pole|electric|poste|luz|energia/i, "broken_light"],
];

const SEVERITY_WORDS: Record<string, number> = { low: 0.3, minor: 0.3, medium: 0.55, moderate: 0.55, high: 0.8, severe: 0.8, critical: 1 };

const pick = (row: Record<string, string>, names: string[]) =>
  names.map((name) => row[name]).find((value) => value !== undefined && value.trim() !== "")?.trim();

const severityOf = (value: string | undefined): number => {
  if (!value) {
    return 0.5;
  }
  const number = Number(value.replace(",", "."));
  if (Number.isFinite(number)) {
    // Accepts 0 to 1 or a 1 to 5 scale.
    return Math.min(1, Math.max(0, number > 1 ? number / 5 : number));
  }
  return SEVERITY_WORDS[value.toLowerCase()] ?? 0.5;
};

const splitCsvLine = (line: string, separator: string): string[] => {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < line.length; index++) {
    const char = line[index];
    if (char === '"' && line[index + 1] === '"' && quoted) {
      cell += '"';
      index++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === separator && !quoted) {
      cells.push(cell);
      cell = "";
    } else {
      cell += char;
    }
  }
  return [...cells, cell];
};

const csvRows = (text: string): Array<Record<string, string>> => {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) {
    return [];
  }
  // Excel in Portugal saves CSV with semicolons.
  const separator = lines[0].includes(";") ? ";" : ",";
  const header = splitCsvLine(lines[0], separator).map((name) => name.trim().toLowerCase());
  return lines.slice(1).map((line) => {
    const cells = splitCsvLine(line, separator);
    return Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""]));
  });
};

const geojsonRows = (text: string): Array<Record<string, string>> =>
  (JSON.parse(text).features ?? [])
    .filter((feature: { geometry?: { type?: string } }) => feature.geometry?.type === "Point")
    .map((feature: { geometry: { coordinates: number[] }; properties?: Record<string, unknown> }) => ({
      ...Object.fromEntries(
        Object.entries(feature.properties ?? {}).map(([key, value]) => [key.toLowerCase(), String(value ?? "")])
      ),
      lon: String(feature.geometry.coordinates[0]),
      lat: String(feature.geometry.coordinates[1]),
    }));

// Reads a council's own list of incidents: a CSV with lat and lon columns, or GeoJSON points.
export const parseReports = (text: string, fileName: string, zoneId: string, now = new Date()) => {
  const rows = /\.(geo)?json$/i.test(fileName) ? geojsonRows(text) : csvRows(text);
  const stamp = now.getTime().toString(36);
  const points: DamagePoint[] = [];
  let skipped = 0;

  rows.forEach((row, index) => {
    const lat = Number(pick(row, ["lat", "latitude", "y"])?.replace(",", "."));
    const lon = Number(pick(row, ["lon", "lng", "long", "longitude", "x"])?.replace(",", "."));
    const category = pick(row, ["category", "type", "class", "categoria", "tipo"]) ?? "";
    const damageClass = CATEGORIES.find(([pattern]) => pattern.test(category))?.[1];
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !damageClass) {
      skipped++;
      return;
    }
    const date = pick(row, ["date", "timestamp", "data"]);
    const parsedDate = date ? new Date(date) : now;
    points.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [lon, lat] },
      properties: {
        id: `${zoneId}-import-${stamp}-${index + 1}`,
        class: damageClass,
        severity: severityOf(pick(row, ["severity", "gravidade"])),
        status: /resol|done|closed|feito/i.test(pick(row, ["status", "estado"]) ?? "") ? "resolved" : "active",
        description: pick(row, ["description", "notes", "descrição", "descricao", "notas"]) ?? category,
        timestamp: (Number.isNaN(parsedDate.getTime()) ? now : parsedDate).toISOString(),
      },
    });
  });

  return { points, skipped };
};
