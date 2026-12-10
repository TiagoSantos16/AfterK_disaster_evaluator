import { useEffect, useState } from "react";

import { IncidentAnnotation, IncidentNote, MapNote } from "../types/dataset";

const STORAGE_KEY = "geoai:incidents";

type StoredIncidents = {
  mapNotes: MapNote[];
  annotations: Record<string, IncidentAnnotation>;
  removedIds: string[];
};

const EMPTY: StoredIncidents = { mapNotes: [], annotations: {}, removedIds: [] };

const loadIncidents = (): StoredIncidents => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY;
  } catch {
    return EMPTY;
  }
};

export function useIncidents() {
  const [stored] = useState(loadIncidents);
  const [mapNotes, setMapNotes] = useState<MapNote[]>(stored.mapNotes);
  const [annotations, setAnnotations] = useState<Record<string, IncidentAnnotation>>(stored.annotations);
  const [removedIds, setRemovedIds] = useState<ReadonlySet<string>>(() => new Set(stored.removedIds));

  useEffect(() => {
    try {
      const data: StoredIncidents = { mapNotes, annotations, removedIds: [...removedIds] };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Storage unavailable — notes just won't persist.
    }
  }, [mapNotes, annotations, removedIds]);

  const addMapNote = (note: MapNote) => setMapNotes((current) => [...current, note]);

  const addIncidentNote = (pointId: string, note: IncidentNote) => {
    setAnnotations((previous) => {
      const current = previous[pointId] ?? { priority: false, notes: [] };
      return { ...previous, [pointId]: { ...current, notes: [...current.notes, note] } };
    });
  };

  const togglePriority = (pointId: string) => {
    setAnnotations((previous) => {
      const current = previous[pointId] ?? { priority: false, notes: [] };
      return { ...previous, [pointId]: { ...current, priority: !current.priority } };
    });
  };

  const removeIncident = (pointId: string) => {
    setRemovedIds((previous) => new Set(previous).add(pointId));
  };

  return { mapNotes, annotations, removedIds, addMapNote, addIncidentNote, togglePriority, removeIncident };
}
