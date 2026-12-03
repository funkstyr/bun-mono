import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { SetConfig } from "./schemas";
import { STORAGE_KEY } from "./storage";
import {
  createSet,
  createWorkout,
  deleteSet,
  deleteWorkout,
  duplicateSet,
  duplicateWorkout,
  restoreSet,
  restoreWorkout,
  updateSet,
  updateWorkout,
  useTimers,
  useWorkouts,
} from "./use-timers";

const tabata: SetConfig = { rounds: 8, activeSec: 20, restSec: 10, prepSec: 5 };

// React 19's act() doesn't hand back the callback's return value.
function mutate<T>(change: () => T): T | undefined {
  let out: T | undefined;

  act(() => {
    out = change();
  });

  return out;
}

function renderLibrary() {
  return renderHook(() => ({ sets: useTimers(), workouts: useWorkouts() }));
}

describe("useTimers / useWorkouts", () => {
  it("start empty when nothing is stored", () => {
    const { result } = renderLibrary();

    expect(result.current).toEqual({ sets: [], workouts: [] });
  });

  it("a created set round-trips through storage", () => {
    const { result } = renderLibrary();

    const created = mutate(() => createSet({ name: "Tabata", config: tabata }));

    expect(result.current.sets).toEqual([created]);
    expect(window.localStorage.getItem(STORAGE_KEY)).toContain('"Tabata"');
  });

  it("keep the same snapshot across renders while storage is unchanged", () => {
    createSet({ name: "Tabata" });

    const { result, rerender } = renderLibrary();
    const before = result.current;

    rerender();

    expect(result.current.sets).toBe(before.sets);
    expect(result.current.workouts).toBe(before.workouts);
  });

  it("pick up a write from another tab via the storage event", () => {
    const { result } = renderLibrary();

    const other = {
      id: "from-other-tab",
      name: "Other tab",
      createdAt: 1,
      updatedAt: 1,
      config: tabata,
    };

    act(() => {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ schemaVersion: 2, sets: [other], workouts: [] }),
      );

      window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
    });

    expect(result.current.sets).toEqual([other]);
  });

  it("a set update is read back with its new name and config", () => {
    const { result } = renderLibrary();
    const set = createSet({ name: "Tabata" });

    act(() => {
      updateSet(set.id, { name: "Long Tabata", config: { ...tabata, rounds: 12 } });
    });

    expect(result.current.sets[0]).toMatchObject({
      id: set.id,
      name: "Long Tabata",
      config: { ...tabata, rounds: 12 },
    });
  });

  it("new and duplicated sets get unique names", () => {
    const { result } = renderLibrary();

    act(() => {
      const first = createSet({ name: "Tabata" });
      createSet({ name: "Tabata" });
      duplicateSet(first.id);
      duplicateSet(first.id);
    });

    expect(result.current.sets.map((s) => s.name)).toEqual([
      "Tabata",
      "Tabata (2)",
      "Tabata (copy)",
      "Tabata (copy 2)",
    ]);
  });

  it("deleting a set drops its workout slots, and restoring it puts them back in place", () => {
    const { result } = renderLibrary();
    const a = createSet({ name: "A" });
    const b = createSet({ name: "B" });
    const workout = createWorkout({ name: "Circuit", slots: [{ setId: a.id }, { setId: b.id }] });

    const deleted = mutate(() => deleteSet(a.id));

    expect(result.current.sets.map((s) => s.name)).toEqual(["B"]);
    expect(result.current.workouts[0]?.slots).toEqual([{ setId: b.id }]);

    act(() => {
      if (deleted) {
        restoreSet(deleted.removedSet, deleted.removedSlots);
      }
    });

    expect(result.current.sets.map((s) => s.name)).toEqual(["B", "A"]);
    expect(result.current.workouts).toEqual([workout]);
  });

  it("a created workout round-trips through storage with its slots", () => {
    const { result } = renderLibrary();
    const set = createSet({ name: "Tabata" });

    const workout = mutate(() =>
      createWorkout({ name: "Morning", prepSec: 15, repeats: 3, slots: [{ setId: set.id }] }),
    );

    expect(result.current.workouts).toEqual([workout]);
    expect(workout).toMatchObject({ prepSec: 15, repeats: 3, slots: [{ setId: set.id }] });
  });

  it("a workout update, duplicate, delete and restore are all read back", () => {
    const { result } = renderLibrary();
    const set = createSet({ name: "Tabata" });
    const workout = createWorkout({ name: "Morning" });

    act(() => {
      updateWorkout(workout.id, { repeats: 2, slots: [{ setId: set.id }] });
      duplicateWorkout(workout.id);
    });

    expect(result.current.workouts.map((w) => [w.name, w.repeats, w.slots.length])).toEqual([
      ["Morning", 2, 1],
      ["Morning (copy)", 2, 1],
    ]);

    const removed = mutate(() => deleteWorkout(workout.id));

    expect(result.current.workouts.map((w) => w.name)).toEqual(["Morning (copy)"]);

    act(() => {
      if (removed) {
        restoreWorkout(removed);
      }
    });

    expect(result.current.workouts.map((w) => w.name)).toEqual(["Morning (copy)", "Morning"]);
  });
});
