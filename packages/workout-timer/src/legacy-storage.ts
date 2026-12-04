import { type } from "arktype";

import { savedSetSchema, savedTimerV1Schema, savedWorkoutSchema } from "./schemas";
import type { SavedSet, SavedTimerV1, SavedWorkout } from "./schemas";

export type LegacyLibrary = { sets: Array<SavedSet>; workouts: Array<SavedWorkout> };

// `workout-timer:v1`, the blob written before the collections:
// { schemaVersion: 1, timers } or { schemaVersion: 2, sets, workouts }.
const legacyBlob = type("string.json.parse").to({
  schemaVersion: "1 | 2",
  "timers?": "unknown[]",
  "sets?": "unknown[]",
  "workouts?": "unknown[]",
});

function setFromV1(timer: SavedTimerV1): SavedSet {
  return {
    id: timer.id,
    name: timer.name,
    createdAt: timer.createdAt,
    updatedAt: timer.updatedAt,
    config: timer.sets[0],
  };
}

// A v1 blob's timers become sets. Each set, workout or timer is validated on
// its own, so one bad entry no longer costs the rest. Text that isn't JSON, or
// another schemaVersion, is an empty library.
export function legacyLibrary(raw: string): LegacyLibrary {
  const blob = legacyBlob(raw);

  if (blob instanceof type.errors) {
    return { sets: [], workouts: [] };
  }

  if (blob.schemaVersion === 1) {
    const timers = (blob.timers ?? []).flatMap((item) => {
      const timer = savedTimerV1Schema(item);

      return timer instanceof type.errors ? [] : [timer];
    });

    return { sets: timers.map(setFromV1), workouts: [] };
  }

  const sets = (blob.sets ?? []).flatMap((item) => {
    const set = savedSetSchema(item);

    return set instanceof type.errors ? [] : [set];
  });

  const workouts = (blob.workouts ?? []).flatMap((item) => {
    const workout = savedWorkoutSchema(item);

    return workout instanceof type.errors ? [] : [workout];
  });

  return { sets, workouts };
}
