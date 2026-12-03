import { useSyncExternalStore } from "react";

import { remove, upsert } from "@projects/local-store/row-collection";
import type { RowCollection } from "@projects/local-store/row-collection";

import { cascadeDeleteSet } from "./cascade";
import type { RemovedSlot } from "./cascade";
import { copyName, uniqueName } from "./names";
import { defaultSetConfig } from "./schemas";
import type { SavedSet, SavedWorkout, SetConfig, Slot } from "./schemas";
import { setOf, timerStore, workoutOf } from "./storage";
import type { TimerStore } from "./storage";

// The saved sets and workouts: reads (as React hooks) and every change, on the
// TanStack DB collections in storage.ts. Rows keep the order they were added in.

const EMPTY_SETS: ReadonlyArray<SavedSet> = [];
const EMPTY_WORKOUTS: ReadonlyArray<SavedWorkout> = [];

type View<T> = { rows: ReadonlyArray<T> | null; read: () => ReadonlyArray<T> };

const setViews = new WeakMap<TimerStore["sets"], View<SavedSet>>();
const workoutViews = new WeakMap<TimerStore["workouts"], View<SavedWorkout>>();

// One cached array per collection, dropped whenever the collection changes, so
// useSyncExternalStore sees the same snapshot between changes. The dropping
// subscription is made before any React listener (subscribing makes the view
// first), so a listener never reads a stale array.
function viewOf<T extends { id: string }>(
  views: WeakMap<RowCollection<T, string>, View<T>>,
  collection: RowCollection<T, string>,
  copy: (row: T) => T,
): View<T> {
  const existing = views.get(collection);

  if (existing !== undefined) {
    return existing;
  }

  const view: View<T> = {
    rows: null,
    read: () => (view.rows ??= collection.toArray.map((row) => copy(row))),
  };

  collection.subscribeChanges(() => {
    view.rows = null;
  });

  views.set(collection, view);

  return view;
}

function setsView(): View<SavedSet> {
  return viewOf(setViews, timerStore().sets, setOf);
}

function workoutsView(): View<SavedWorkout> {
  return viewOf(workoutViews, timerStore().workouts, workoutOf);
}

function subscribeSets(listener: () => void): () => void {
  setsView();

  const subscription = timerStore().sets.subscribeChanges(listener);

  return () => {
    subscription.unsubscribe();
  };
}

function subscribeWorkouts(listener: () => void): () => void {
  workoutsView();

  const subscription = timerStore().workouts.subscribeChanges(listener);

  return () => {
    subscription.unsubscribe();
  };
}

export function useTimers(): ReadonlyArray<SavedSet> {
  return useSyncExternalStore(
    subscribeSets,
    () => setsView().read(),
    () => EMPTY_SETS,
  );
}

export function useWorkouts(): ReadonlyArray<SavedWorkout> {
  return useSyncExternalStore(
    subscribeWorkouts,
    () => workoutsView().read(),
    () => EMPTY_WORKOUTS,
  );
}

function readSet(store: TimerStore, id: string): SavedSet | undefined {
  const row = store.sets.get(id);

  return row === undefined ? undefined : setOf(row);
}

function readWorkout(store: TimerStore, id: string): SavedWorkout | undefined {
  const row = store.workouts.get(id);

  return row === undefined ? undefined : workoutOf(row);
}

function copySlots(slots: ReadonlyArray<Slot>): Array<Slot> {
  return slots.map((slot) => ({ setId: slot.setId }));
}

export function createSet(input?: { name?: string; config?: SetConfig }): SavedSet {
  const store = timerStore();
  const now = Date.now();

  const set: SavedSet = {
    id: crypto.randomUUID(),
    name: uniqueName(input?.name ?? "New set", store.sets.toArray),
    createdAt: now,
    updatedAt: now,
    config: input?.config ?? defaultSetConfig(),
  };

  store.sets.insert(set);

  return set;
}

export function updateSet(
  id: string,
  patch: Partial<Pick<SavedSet, "name">> & { config?: SetConfig },
): SavedSet | null {
  const store = timerStore();
  const prev = readSet(store, id);

  if (prev === undefined) {
    return null;
  }

  const next: SavedSet = {
    ...prev,
    name: patch.name ?? prev.name,
    config: patch.config ?? prev.config,
    updatedAt: Date.now(),
  };

  upsert(store.sets, next);

  return next;
}

export function duplicateSet(id: string): SavedSet | null {
  const store = timerStore();
  const source = readSet(store, id);

  if (source === undefined) {
    return null;
  }

  const now = Date.now();

  const copy: SavedSet = {
    id: crypto.randomUUID(),
    name: copyName(source.name, store.sets.toArray),
    createdAt: now,
    updatedAt: now,
    config: { ...source.config },
  };

  store.sets.insert(copy);

  return copy;
}

export type DeleteSetResult = {
  removedSet: SavedSet;
  removedSlots: Array<RemovedSlot>;
};

export function deleteSet(id: string): DeleteSetResult | null {
  const store = timerStore();
  const removedSet = readSet(store, id);

  if (removedSet === undefined) {
    return null;
  }

  const { nextWorkouts, removedSlots } = cascadeDeleteSet(
    store.workouts.toArray.map((row) => workoutOf(row)),
    id,
  );

  remove(store.sets, id);

  for (const workout of nextWorkouts) {
    upsert(store.workouts, workout);
  }

  return { removedSet, removedSlots };
}

export function restoreSet(
  snapshot: SavedSet,
  removedSlots: ReadonlyArray<RemovedSlot> = [],
): void {
  const store = timerStore();

  if (!store.sets.has(snapshot.id)) {
    store.sets.insert({ ...snapshot, config: { ...snapshot.config } });
  }

  const restored = new Map<string, SavedWorkout>();

  for (const removed of removedSlots) {
    const target = restored.get(removed.workoutId) ?? readWorkout(store, removed.workoutId);

    if (target === undefined) {
      continue;
    }

    const slots = copySlots(target.slots);

    slots.splice(Math.min(removed.slotIndex, slots.length), 0, { ...removed.slot });

    restored.set(target.id, { ...target, slots });
  }

  for (const workout of restored.values()) {
    upsert(store.workouts, workout);
  }
}

export type CreateWorkoutInput = {
  name?: string;
  prepSec?: number;
  repeats?: number;
  slots?: Array<Slot>;
};

export function createWorkout(input?: CreateWorkoutInput): SavedWorkout {
  const store = timerStore();
  const now = Date.now();

  const workout: SavedWorkout = {
    id: crypto.randomUUID(),
    name: uniqueName(input?.name ?? "New workout", store.workouts.toArray),
    createdAt: now,
    updatedAt: now,
    prepSec: input?.prepSec ?? 10,
    repeats: input?.repeats ?? 1,
    slots: input?.slots ? copySlots(input.slots) : [],
  };

  store.workouts.insert(workout);

  return workout;
}

export function updateWorkout(
  id: string,
  patch: Partial<Pick<SavedWorkout, "name" | "prepSec" | "repeats">> & { slots?: Array<Slot> },
): SavedWorkout | null {
  const store = timerStore();
  const prev = readWorkout(store, id);

  if (prev === undefined) {
    return null;
  }

  const next: SavedWorkout = {
    ...prev,
    name: patch.name ?? prev.name,
    prepSec: patch.prepSec ?? prev.prepSec,
    repeats: patch.repeats ?? prev.repeats,
    slots: patch.slots ? copySlots(patch.slots) : prev.slots,
    updatedAt: Date.now(),
  };

  upsert(store.workouts, next);

  return next;
}

export function duplicateWorkout(id: string): SavedWorkout | null {
  const store = timerStore();
  const source = readWorkout(store, id);

  if (source === undefined) {
    return null;
  }

  const now = Date.now();

  const copy: SavedWorkout = {
    id: crypto.randomUUID(),
    name: copyName(source.name, store.workouts.toArray),
    createdAt: now,
    updatedAt: now,
    prepSec: source.prepSec,
    repeats: source.repeats,
    slots: copySlots(source.slots),
  };

  store.workouts.insert(copy);

  return copy;
}

export function deleteWorkout(id: string): SavedWorkout | null {
  const store = timerStore();
  const removed = readWorkout(store, id);

  if (removed === undefined) {
    return null;
  }

  remove(store.workouts, id);

  return removed;
}

export function restoreWorkout(snapshot: SavedWorkout): SavedWorkout {
  const store = timerStore();

  if (!store.workouts.has(snapshot.id)) {
    store.workouts.insert({ ...snapshot, slots: copySlots(snapshot.slots) });
  }

  return snapshot;
}
