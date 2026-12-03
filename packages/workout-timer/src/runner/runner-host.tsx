import { useEffect, useEffectEvent, useRef, useState } from "react";

import { toast } from "@projects/core-ui/toast";

import type { SavedSet, SavedWorkout } from "../schemas";
import type { TimerAppNavigate } from "../timer-app";
import { useTimers, useWorkouts } from "../timer-store";
import { RunnerView } from "./runner-view";

export type RunnerHostProps = {
  setId: string;
  onNavigate: TimerAppNavigate;
};

export function RunnerHost({ setId, onNavigate }: RunnerHostProps) {
  const sets = useTimers();
  const [snapshot] = useState<SavedSet | null>(() => sets.find((s) => s.id === setId) ?? null);

  // The snapshot is frozen at mount, so a missing set is a one-shot redirect, not state to sync.
  const redirectToList = useEffectEvent(() => {
    onNavigate({ view: "list", kind: "set", id: null });
  });

  useEffect(() => {
    if (!snapshot) {
      redirectToList();
    }
  }, [snapshot]);

  if (!snapshot) {
    return null;
  }

  return <RunnerView kind="set" set={snapshot} onNavigate={onNavigate} />;
}

export type WorkoutRunnerHostProps = {
  workoutId: string;
  onNavigate: TimerAppNavigate;
};

type WorkoutSnapshot = { workout: SavedWorkout; resolvedSets: Array<SavedSet> };

export function WorkoutRunnerHost({ workoutId, onNavigate }: WorkoutRunnerHostProps) {
  const workouts = useWorkouts();
  const sets = useTimers();

  const [snapshot] = useState<WorkoutSnapshot | null>(() => {
    const workout = workouts.find((w) => w.id === workoutId);

    if (!workout) {
      return null;
    }

    const setsById = new Map(sets.map((s) => [s.id, s]));
    const resolved: Array<SavedSet> = [];

    for (const slot of workout.slots) {
      const found = setsById.get(slot.setId);

      if (!found) {
        return null;
      }

      resolved.push(found);
    }

    if (resolved.length === 0) {
      return null;
    }

    return { workout, resolvedSets: resolved };
  });

  // Guards StrictMode's double effect run so the toast fires once.
  const abortedRef = useRef(false);

  const abortToList = useEffectEvent(() => {
    if (abortedRef.current) {
      return;
    }

    abortedRef.current = true;
    toast.error("Couldn't start workout — a referenced set is missing.");
    onNavigate({ view: "list", kind: "workout", id: null });
  });

  useEffect(() => {
    if (!snapshot) {
      abortToList();
    }
  }, [snapshot]);

  if (!snapshot) {
    return null;
  }

  return (
    <RunnerView
      kind="workout"
      workout={snapshot.workout}
      resolvedSets={snapshot.resolvedSets}
      onNavigate={onNavigate}
    />
  );
}
