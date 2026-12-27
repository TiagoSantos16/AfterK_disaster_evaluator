import { useCallback, useEffect, useState } from "react";

import { RoadStatus, RoadUpdate } from "../types/dataset";

const STORAGE_KEY = "geoai:roads";
const REFRESH_MS = 30_000;

const loadUpdates = (): Record<string, RoadUpdate[]> => {
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
  } catch {
    return {};
  }
};

// With a backend, progress is shared through it and the browser keeps a copy for when it is down.
export function useRoadProgress(zoneId: string, apiBase: string) {
  const [updates, setUpdates] = useState(loadUpdates);
  const [shared, setShared] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updates));
    } catch {
      // Storage unavailable, progress just won't persist.
    }
  }, [updates]);

  const refresh = useCallback(async () => {
    if (!apiBase) {
      return;
    }
    try {
      const response = await fetch(`${apiBase}/api/v1/roads/${zoneId}`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const remote: Record<string, RoadUpdate[]> = await response.json();
      setUpdates((previous) => {
        const others = Object.entries(previous).filter(([key]) => !key.startsWith(`${zoneId}:`));
        const zone = Object.entries(remote).map(([rank, list]) => [`${zoneId}:${rank}`, list]);
        return Object.fromEntries([...others, ...zone]);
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

  const setStatus = (rank: number, status: RoadStatus, date: string) => {
    const key = `${zoneId}:${rank}`;
    setUpdates((previous) => {
      const kept = (previous[key] ?? []).filter((update) => update.date !== date);
      const next = [...kept, { status, date }].sort((left, right) => left.date.localeCompare(right.date));
      return { ...previous, [key]: next };
    });
    if (shared) {
      fetch(`${apiBase}/api/v1/roads/${zoneId}/${rank}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, date }),
      }).catch(() => setShared(false));
    }
  };

  const updatesFor = (rank: number) => updates[`${zoneId}:${rank}`] ?? [];

  return { updates, updatesFor, setStatus, shared };
}
