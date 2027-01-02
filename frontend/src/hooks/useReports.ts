import { useCallback, useEffect, useState } from "react";

import { DamagePoint } from "../types/dataset";

const STORAGE_KEY = "geoai:reports";
const REFRESH_MS = 30_000;

type ReportStatus = DamagePoint["properties"]["status"];
type Stored = { imported: Record<string, DamagePoint[]>; status: Record<string, ReportStatus> };

const load = (): Stored => {
  try {
    return { imported: {}, status: {}, ...JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") };
  } catch {
    return { imported: {}, status: {} };
  }
};

// Imported reports and resolved marks, shared through the backend like road progress.
export function useReports(zoneId: string, apiBase: string) {
  const [stored, setStored] = useState(load);
  const [shared, setShared] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // Storage unavailable, reports just won't persist.
    }
  }, [stored]);

  const refresh = useCallback(async () => {
    if (!apiBase) {
      return;
    }
    try {
      const response = await fetch(`${apiBase}/api/v1/reports/${zoneId}`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const remote: { imported: DamagePoint[]; status: Record<string, ReportStatus> } = await response.json();
      setStored((previous) => {
        const status = Object.fromEntries(Object.entries(previous.status).filter(([key]) => !key.startsWith(`${zoneId}:`)));
        for (const [id, value] of Object.entries(remote.status)) {
          status[`${zoneId}:${id}`] = value;
        }
        return { imported: { ...previous.imported, [zoneId]: remote.imported }, status };
      });
      setShared(true);
    } catch {
      setShared(false);
    }
  }, [apiBase, zoneId]);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const send = (path: string, method: string, body: unknown) =>
    fetch(`${apiBase}/api/v1/reports/${zoneId}${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => setShared(false));

  const addReports = (points: DamagePoint[]) => {
    setStored((previous) => ({
      ...previous,
      imported: { ...previous.imported, [zoneId]: [...(previous.imported[zoneId] ?? []), ...points] },
    }));
    if (shared) {
      send("", "POST", { features: points });
    }
  };

  const setStatus = (id: string, status: ReportStatus) => {
    setStored((previous) => ({ ...previous, status: { ...previous.status, [`${zoneId}:${id}`]: status } }));
    if (shared) {
      send(`/${encodeURIComponent(id)}`, "PUT", { status });
    }
  };

  const withStatus = (points: DamagePoint[]): DamagePoint[] =>
    points.map((point) => {
      const status = stored.status[`${zoneId}:${point.properties.id}`];
      return status ? { ...point, properties: { ...point.properties, status } } : point;
    });

  return { imported: stored.imported[zoneId] ?? [], withStatus, addReports, setStatus, shared };
}
