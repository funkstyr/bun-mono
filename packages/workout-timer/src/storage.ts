import { perStorage } from "@projects/local-store/browser-storage";
import type { StorageApi } from "@projects/local-store/browser-storage";
import { migrateLegacyKey } from "@projects/local-store/legacy-key";
import { createRowCollection, upsert } from "@projects/local-store/row-collection";
import type { RowCollection } from "@projects/local-store/row-collection";

import { legacyLibrary } from "./legacy-storage";
import { savedSetSchema, savedWorkoutSchema } from "./schemas";
import type { SavedSet, SavedWorkout } from "./schemas";

export const SETS_STORAGE_KEY = "workout-timer:sets";
export const WORKOUTS_STORAGE_KEY = "workout-timer:workouts";

// The single blob written before the collections: read once on load, moved in, removed.
export const STORAGE_KEY = "workout-timer:v1";

export type TimerStore = {
  sets: RowCollection<SavedSet, string>;
  workouts: RowCollection<SavedWorkout, string>;
};

export type Library = { sets: ReadonlyArray<SavedSet>; workouts: ReadonlyArray<SavedWorkout> };

export function createTimerStore(storage: StorageApi): TimerStore {
  const store: TimerStore = {
    sets: createRowCollection<SavedSet, string>({
      storageKey: SETS_STORAGE_KEY,
      storage,
      schema: savedSetSchema,
    }),
    workouts: createRowCollection<SavedWorkout, string>({
      storageKey: WORKOUTS_STORAGE_KEY,
      storage,
      schema: savedWorkoutSchema,
    }),
  };

  migrateLegacyKey(storage, STORAGE_KEY, (raw) => {
    const legacy = legacyLibrary(raw);

    for (const set of legacy.sets) {
      upsert(store.sets, set);
    }

    for (const workout of legacy.workouts) {
      upsert(store.workouts, workout);
    }
  });

  return store;
}

export const timerStore: () => TimerStore = perStorage(createTimerStore);

// Rows are copied field by field, so TanStack DB's `$` virtual props stay behind.

export function setOf(row: SavedSet): SavedSet {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    config: { ...row.config },
  };
}

export function workoutOf(row: SavedWorkout): SavedWorkout {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    prepSec: row.prepSec,
    repeats: row.repeats,
    slots: row.slots.map((slot) => ({ setId: slot.setId })),
  };
}

export function readLibrary(store: TimerStore = timerStore()): Library {
  return { sets: store.sets.toArray.map(setOf), workouts: store.workouts.toArray.map(workoutOf) };
}
