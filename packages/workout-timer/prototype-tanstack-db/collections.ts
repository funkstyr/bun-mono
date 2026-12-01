// PROTOTYPE — throwaway. The interesting bit: what does the timer's persistence
// look like expressed as TanStack DB collections instead of the hand-rolled
// storage.ts + use-timers.ts subscribe/notify/storage-event plumbing?
//
// This module is the part that *could* be lifted into the real package if the
// answer is "yes". The cli.ts TUI around it is pure throwaway.

import {
  createCollection,
  createLiveQueryCollection,
  localStorageCollectionOptions,
} from "@tanstack/db";

import { defaultSetConfig, savedSetSchema, savedWorkoutSchema } from "../src/schemas.ts";
import type { SavedSet, SavedWorkout } from "../src/schemas.ts";
import { fileStorage, noopEventApi } from "./storage-shim.ts";

// --- Collections -----------------------------------------------------------
//
// Note what's GONE compared to storage.ts: no manual JSON.parse/stringify, no
// `subscribe`/`notify` pub-sub, no `window.addEventListener("storage", ...)`.
// The arktype schemas drop straight in as Standard Schemas for validation.

export const setsCollection = createCollection(
  localStorageCollectionOptions({
    id: "proto-sets",
    storageKey: "workout-timer-proto:sets",
    storage: fileStorage,
    storageEventApi: noopEventApi,
    getKey: (s) => s.id,
    schema: savedSetSchema,
  }),
);

export const workoutsCollection = createCollection(
  localStorageCollectionOptions({
    id: "proto-workouts",
    storageKey: "workout-timer-proto:workouts",
    storage: fileStorage,
    storageEventApi: noopEventApi,
    getKey: (w) => w.id,
    schema: savedWorkoutSchema,
  }),
);

// --- A live query ----------------------------------------------------------
//
// Sets, ordered by name, recomputed incrementally as the collection changes.
// This is the ergonomics win for *flat* entities: declarative + reactive, no
// re-sorting by hand on every render.

export const setsByName = createLiveQueryCollection((q) =>
  q.from({ s: setsCollection }).orderBy(({ s }) => s.name),
);

// --- Mutations -------------------------------------------------------------
// Direct .insert / .update / .delete — they persist to the file synchronously.

export function addSet(name: string): void {
  const now = Date.now();
  setsCollection.insert({
    id: crypto.randomUUID(),
    name,
    createdAt: now,
    updatedAt: now,
    config: defaultSetConfig(),
  });
}

export function renameSet(id: string, name: string): void {
  setsCollection.update(id, (draft) => {
    draft.name = name;
    draft.updatedAt = Date.now();
  });
}

export function deleteSet(id: string): void {
  setsCollection.delete(id);
}

export function addWorkout(name: string): void {
  const now = Date.now();
  workoutsCollection.insert({
    id: crypto.randomUUID(),
    name,
    createdAt: now,
    updatedAt: now,
    prepSec: 5,
    repeats: 1,
    slots: [],
  });
}

// Append a set reference to a workout. This is where the timer's data shape
// bites: `slots` is a nested array on the workout document, so we mutate the
// draft in place rather than relating two flat tables.
export function addSlot(workoutId: string, setId: string): void {
  workoutsCollection.update(workoutId, (draft) => {
    draft.slots.push({ setId });
    draft.updatedAt = Date.now();
  });
}

// --- Reading the resolved view ---------------------------------------------
//
// The timer UI needs "workout with its set names + total duration". Because
// slots are an embedded array (not their own collection), a relational
// live-query JOIN doesn't fit cleanly — we resolve against setsCollection.state
// in plain JS. THIS is the key finding to evaluate: flat entities love live
// queries; nested aggregates still need manual resolution (or normalising slots
// into their own collection to get reactive joins back).

export type ResolvedWorkout = {
  workout: SavedWorkout;
  setNames: string[];
  totalActiveSec: number;
};

export function resolveWorkouts(): ResolvedWorkout[] {
  const setsById = setsCollection.state; // Map<id, SavedSet>
  return workoutsCollection.toArray.map((workout) => {
    const resolved = workout.slots.map((slot) => setsById.get(slot.setId));
    return {
      workout,
      setNames: resolved.map((s: SavedSet | undefined) => s?.name ?? "⟨deleted set⟩"),
      totalActiveSec: resolved.reduce(
        (sum: number, s: SavedSet | undefined) =>
          sum + (s ? s.config.rounds * s.config.activeSec * workout.repeats : 0),
        0,
      ),
    };
  });
}

export async function preloadAll(): Promise<void> {
  await Promise.all([setsCollection.preload(), workoutsCollection.preload(), setsByName.preload()]);
}

export function clearAll(): void {
  setsCollection.utils.clearStorage();
  workoutsCollection.utils.clearStorage();
}
