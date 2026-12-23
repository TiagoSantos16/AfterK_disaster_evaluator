import { useEffect, useState } from "react";

import { RoadStatus, RoadUpdate } from "../types/dataset";

const STORAGE_KEY = "geoai:roads";

const loadUpdates = (): Record<string, RoadUpdate[]> => {
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
  } catch {
    return {};
  }
};

export function useRoadProgress(zoneId: string) {
  const [updates, setUpdates] = useState(loadUpdates);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updates));
    } catch {
      // Storage unavailable, progress just won't persist.
    }
  }, [updates]);

  const setStatus = (rank: number, status: RoadStatus, date: string) => {
    const key = `${zoneId}:${rank}`;
    setUpdates((previous) => {
      const kept = (previous[key] ?? []).filter((update) => update.date !== date);
      const next = [...kept, { status, date }].sort((left, right) => left.date.localeCompare(right.date));
      return { ...previous, [key]: next };
    });
  };

  const updatesFor = (rank: number) => updates[`${zoneId}:${rank}`] ?? [];

  return { updates, updatesFor, setStatus };
}
