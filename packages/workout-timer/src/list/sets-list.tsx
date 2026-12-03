import { useCallback, useMemo } from "react";
import { PlusIcon } from "lucide-react";

import { Button } from "@projects/core-ui/button";
import { Card, CardContent, CardDescription, CardTitle } from "@projects/core-ui/card";
import { toast } from "@projects/core-ui/toast";

import { formatMmSs } from "../format";
import type { SavedSet } from "../schemas";
import type { TimerAppNavigate } from "../timer-app";
import { deleteSet, duplicateSet, restoreSet, useTimers, useWorkouts } from "../timer-store";
import { SavedItemCard } from "./saved-item-card";

export function SetsList({ onNavigate }: { onNavigate: TimerAppNavigate }) {
  const sets = useTimers();
  const workouts = useWorkouts();

  const sorted = useMemo(() => sets.toSorted((a, b) => b.updatedAt - a.updatedAt), [sets]);

  const usedByCount = useMemo(() => {
    const counts = new Map<string, number>();

    for (const workout of workouts) {
      const seen = new Set<string>();

      for (const slot of workout.slots) {
        if (seen.has(slot.setId)) {
          continue;
        }

        seen.add(slot.setId);
        counts.set(slot.setId, (counts.get(slot.setId) ?? 0) + 1);
      }
    }

    return counts;
  }, [workouts]);

  const handleCreate = useCallback(
    () => onNavigate({ view: "edit", kind: "set", id: null }),
    [onNavigate],
  );

  const handleStart = useCallback(
    (id: string) => onNavigate({ view: "run", kind: "set", id }),
    [onNavigate],
  );

  const handleEdit = useCallback(
    (id: string) => onNavigate({ view: "edit", kind: "set", id }),
    [onNavigate],
  );

  const handleDuplicate = useCallback((id: string) => {
    duplicateSet(id);
  }, []);

  const handleDelete = useCallback((set: SavedSet) => {
    const result = deleteSet(set.id);

    if (!result) {
      return;
    }

    const { removedSet, removedSlots } = result;
    const distinctWorkouts = new Set(removedSlots.map((r) => r.workoutId)).size;

    const message =
      distinctWorkouts > 0
        ? `Deleted "${removedSet.name}" (removed from ${distinctWorkouts} workout${distinctWorkouts === 1 ? "" : "s"})`
        : `Deleted "${removedSet.name}"`;

    toast(message, {
      action: {
        label: "Undo",
        onAction: () => {
          restoreSet(removedSet, removedSlots);
        },
      },
    });
  }, []);

  const createButton = (
    <Button onClick={handleCreate}>
      <PlusIcon aria-hidden="true" /> Create set
    </Button>
  );

  if (sorted.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-4 py-8 text-center">
          <CardTitle>No saved sets yet</CardTitle>
          <CardDescription>Create one to get started.</CardDescription>
          {createButton}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">{createButton}</div>

      <ul className="space-y-3">
        {sorted.map((set) => (
          <li key={set.id}>
            <SetCard
              set={set}
              usedInCount={usedByCount.get(set.id) ?? 0}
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

function SetCard({
  set,
  usedInCount,
  onStart,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  set: SavedSet;
  usedInCount: number;
  onStart: (id: string) => void;
  onEdit: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (set: SavedSet) => void;
}) {
  const config = set.config;
  const summary = `${config.rounds} rounds · ${formatMmSs(config.activeSec)} active / ${formatMmSs(config.restSec)} rest`;

  const usedInLabel =
    usedInCount > 0 ? `Used in ${usedInCount} workout${usedInCount === 1 ? "" : "s"}` : null;

  const handleStart = useCallback(() => onStart(set.id), [onStart, set.id]);
  const handleEdit = useCallback(() => onEdit(set.id), [onEdit, set.id]);
  const handleDuplicate = useCallback(() => onDuplicate(set.id), [onDuplicate, set.id]);
  const handleDelete = useCallback(() => onDelete(set), [onDelete, set]);

  return (
    <SavedItemCard
      name={set.name}
      onStart={handleStart}
      onEdit={handleEdit}
      onDuplicate={handleDuplicate}
      onDelete={handleDelete}
    >
      <CardDescription>{summary}</CardDescription>

      {usedInLabel ? <CardDescription>{usedInLabel}</CardDescription> : null}
    </SavedItemCard>
  );
}
