import { useCallback, useMemo } from "react";
import { ListOrderedIcon, PlusIcon } from "lucide-react";

import { Button } from "@projects/core-ui/button";
import { CardDescription } from "@projects/core-ui/card";
import { toast } from "@projects/core-ui/toast";

import { computeWorkoutDuration } from "../format";
import type { SavedSet, SavedWorkout } from "../schemas";
import type { TimerAppNavigate } from "../timer-app";
import {
  deleteWorkout,
  duplicateWorkout,
  restoreWorkout,
  useTimers,
  useWorkouts,
} from "../timer-store";
import { workoutSummary } from "../workout/workout-summary";
import { EmptyState } from "./empty-state";
import { SavedItemCard } from "./saved-item-card";

const WORKOUT_STEPS = ["Create a set", "Build a workout", "Press start"] as const;

export function WorkoutsList({ onNavigate }: { onNavigate: TimerAppNavigate }) {
  const workouts = useWorkouts();
  const sets = useTimers();

  const setsById = useMemo(() => {
    const map = new Map<string, SavedSet>();

    for (const set of sets) {
      map.set(set.id, set);
    }

    return map;
  }, [sets]);

  const sorted = useMemo(() => workouts.toSorted((a, b) => b.updatedAt - a.updatedAt), [workouts]);

  const handleBuild = useCallback(
    () => onNavigate({ view: "edit", kind: "workout", id: null }),
    [onNavigate],
  );

  const handleEdit = useCallback(
    (id: string) => onNavigate({ view: "edit", kind: "workout", id }),
    [onNavigate],
  );

  const handleStart = useCallback(
    (id: string) => onNavigate({ view: "run", kind: "workout", id }),
    [onNavigate],
  );

  const handleDuplicate = useCallback((id: string) => {
    duplicateWorkout(id);
  }, []);

  const handleDelete = useCallback((workout: SavedWorkout) => {
    const snapshot: SavedWorkout = {
      ...workout,
      slots: workout.slots.map((s) => ({ ...s })),
    };

    deleteWorkout(workout.id);
    toast(`Deleted "${snapshot.name}"`, {
      action: {
        label: "Undo",
        onAction: () => {
          restoreWorkout(snapshot);
        },
      },
    });
  }, []);

  const createButton = (
    <Button onClick={handleBuild}>
      <PlusIcon aria-hidden="true" /> Build workout
    </Button>
  );

  if (sorted.length === 0) {
    return (
      <EmptyState
        icon={ListOrderedIcon}
        title="No workouts yet"
        description="A workout runs your sets back to back, as many passes as you like."
        steps={WORKOUT_STEPS}
      >
        {createButton}
      </EmptyState>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">{createButton}</div>

      <ul className="space-y-3">
        {sorted.map((workout) => (
          <li key={workout.id}>
            <WorkoutCard
              workout={workout}
              setsById={setsById}
              onStart={handleStart}
              onEdit={handleEdit}
              onDuplicate={handleDuplicate}
              onDelete={handleDelete}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function WorkoutCard({
  workout,
  setsById,
  onStart,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  workout: SavedWorkout;
  setsById: Map<string, SavedSet>;
  onStart: (id: string) => void;
  onEdit: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (workout: SavedWorkout) => void;
}) {
  const resolved = useMemo(
    () => workout.slots.map((slot) => setsById.get(slot.setId)),
    [workout.slots, setsById],
  );

  const durationMs = useMemo(() => computeWorkoutDuration(workout, resolved), [workout, resolved]);

  const summary = workoutSummary({
    setCount: workout.slots.length,
    repeats: workout.repeats,
    durationMs,
  });

  const handleStart = useCallback(() => onStart(workout.id), [onStart, workout.id]);
  const handleEdit = useCallback(() => onEdit(workout.id), [onEdit, workout.id]);
  const handleDuplicate = useCallback(() => onDuplicate(workout.id), [onDuplicate, workout.id]);
  const handleDelete = useCallback(() => onDelete(workout), [onDelete, workout]);

  return (
    <SavedItemCard
      name={workout.name}
      onStart={handleStart}
      onEdit={handleEdit}
      onDuplicate={handleDuplicate}
      onDelete={handleDelete}
    >
      <CardDescription>{summary}</CardDescription>
    </SavedItemCard>
  );
}
