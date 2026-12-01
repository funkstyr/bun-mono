import { type } from "arktype";

import { emptyStore, storedV1Schema, storedV2Schema } from "./schemas";
import type { SavedSet, StoredV1, StoredV2 } from "./schemas";

export const STORAGE_KEY = "workout-timer:v1";

function migrateV1ToV2(v1: StoredV1): StoredV2 {
  const sets: Array<SavedSet> = v1.timers.map((timer) => ({
    id: timer.id,
    name: timer.name,
    createdAt: timer.createdAt,
    updatedAt: timer.updatedAt,
    config: timer.sets[0],
  }));

  return { schemaVersion: 2, sets, workouts: [] };
}

const listeners = new Set<() => void>();

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

function readRaw(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function loadAndMigrate(): StoredV2 {
  const raw = readRaw();

  if (raw === null) {
    return emptyStore();
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptyStore();
  }

  const v2 = storedV2Schema(parsed);

  if (!(v2 instanceof type.errors)) {
    return v2;
  }

  const v1 = storedV1Schema(parsed);

  if (!(v1 instanceof type.errors)) {
    return migrateV1ToV2(v1);
  }

  return emptyStore();
}

export function saveAll(state: StoredV2): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    return;
  }

  notify();
}
