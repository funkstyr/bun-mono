import { describe, expect, it } from "vitest";

import type { SavedSet, SavedWorkout, StoredV1, StoredV2 } from "./schemas";
import { createTimerStore, readLibrary, STORAGE_KEY } from "./storage";

const empty = { sets: [], workouts: [] };

const squats: SavedSet = {
  id: "id-a",
  name: "Squats",
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_001_000,
  config: { rounds: 5, activeSec: 30, restSec: 10, prepSec: 5 },
};

const lunges: SavedSet = {
  id: "id-b",
  name: "Lunges",
  createdAt: 1_700_000_002_000,
  updatedAt: 1_700_000_003_000,
  config: { rounds: 3, activeSec: 45, restSec: 15, prepSec: 0 },
};

const legs: SavedWorkout = {
  id: "w-1",
  name: "Legs",
  createdAt: 1_700_000_004_000,
  updatedAt: 1_700_000_004_000,
  prepSec: 10,
  repeats: 2,
  slots: [{ setId: "id-b" }, { setId: "id-a" }],
};

// The blobs `workout-timer:v1` held before the collections.
const v1: StoredV1 = {
  schemaVersion: 1,
  timers: [squats, lunges].map((set) => ({
    id: set.id,
    name: set.name,
    createdAt: set.createdAt,
    updatedAt: set.updatedAt,
    sets: [set.config],
  })),
};

const v2: StoredV2 = { schemaVersion: 2, sets: [squats, lunges], workouts: [legs] };

function storeLegacy(raw: string): void {
  window.localStorage.setItem(STORAGE_KEY, raw);
}

describe("migration from workout-timer:v1", () => {
  it("starts empty when nothing is stored", () => {
    expect(readLibrary()).toEqual(empty);
  });

  it("moves a v2 blob's sets and workouts, in order, and removes the old key", () => {
    storeLegacy(JSON.stringify(v2));

    expect(readLibrary()).toEqual({ sets: [squats, lunges], workouts: [legs] });
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("turns a v1 blob's timers into sets", () => {
    storeLegacy(JSON.stringify(v1));

    expect(readLibrary()).toEqual({ sets: [squats, lunges], workouts: [] });
  });

  it("the migrated library is still there on the next load", () => {
    storeLegacy(JSON.stringify(v2));

    readLibrary();

    expect(readLibrary(createTimerStore(window.localStorage))).toEqual({
      sets: [squats, lunges],
      workouts: [legs],
    });
  });

  it("keeps the valid entries of a blob with one broken set", () => {
    storeLegacy(
      JSON.stringify({
        ...v2,
        sets: [squats, { ...lunges, config: { ...lunges.config, rounds: 0 } }],
      }),
    );

    expect(readLibrary()).toEqual({ sets: [squats], workouts: [legs] });
  });

  it("drops text that isn't JSON, and removes it", () => {
    storeLegacy("{not json");

    expect(readLibrary()).toEqual(empty);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("ignores a blob from an unknown schemaVersion", () => {
    storeLegacy(JSON.stringify({ schemaVersion: 99, sets: [squats], workouts: [] }));

    expect(readLibrary()).toEqual(empty);
  });
});

describe("collections", () => {
  it("a stored set edited out of bounds is dropped on load, the rest kept", () => {
    const store = createTimerStore(window.localStorage);

    store.sets.insert(squats);

    store.sets.insert(lunges);

    const raw = window.localStorage.getItem("workout-timer:sets") ?? "";

    window.localStorage.setItem("workout-timer:sets", raw.replace('"rounds":3', '"rounds":0'));

    expect(readLibrary(createTimerStore(window.localStorage)).sets).toEqual([squats]);
  });
});
