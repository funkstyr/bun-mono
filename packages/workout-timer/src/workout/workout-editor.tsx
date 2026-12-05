import { useCallback, useId, useMemo, useState } from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { DragEndEvent } from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { useForm } from "@tanstack/react-form";
import { type } from "arktype";

import { Button } from "@projects/core-ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@projects/core-ui/dialog";

import { NameTextField } from "../form/name-text-field";
import { NumberField } from "../form/number-field";
import { nameSchema, prepSecSchema, repeatsSchema } from "../schemas";
import type { SavedSet, Slot } from "../schemas";
import type { TimerAppNavigate } from "../timer-app";
import { createWorkout, updateWorkout, useTimers, useWorkouts } from "../timer-store";
import { SetPicker } from "./set-picker";
import { newSlotDraft, slotsToDraft } from "./slot-draft";
import type { SlotDraft } from "./slot-draft";
import { SlotEmptyState, SortableSlotRow } from "./slot-list";

export type WorkoutEditorProps = {
  id: string | null;
  onClose: () => void;
  onNavigate: TimerAppNavigate;
};

type EditorFormValues = {
  name: string;
  prepSec: number;
  repeats: number;
};

const validateName = ({ value }: { value: string }): string | undefined => {
  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return "Name is required";
  }

  const result = nameSchema(trimmed);

  if (result instanceof type.errors) {
    return "Name must be between 1 and 60 characters";
  }

  return undefined;
};

const validatePrepSec = ({ value }: { value: number }): string | undefined => {
  const result = prepSecSchema(value);

  if (result instanceof type.errors) {
    return "Prep must be between 0 and 60 seconds";
  }

  return undefined;
};

const validateRepeats = ({ value }: { value: number }): string | undefined => {
  const result = repeatsSchema(value);

  if (result instanceof type.errors) {
    return "Repeats must be between 1 and 99";
  }

  return undefined;
};

const nameValidators = { onChange: validateName, onBlur: validateName };
const prepSecValidators = { onChange: validatePrepSec };
const repeatsValidators = { onChange: validateRepeats };

const submitSelector = (s: { canSubmit: boolean; isSubmitting: boolean }) => ({
  canSubmit: s.canSubmit,
  isSubmitting: s.isSubmitting,
});

const MAX_SLOTS = 50;

const dragActivationConstraint = { distance: 4 };
const touchActivationConstraint = { delay: 150, tolerance: 8 };

export function WorkoutEditor({ id, onClose, onNavigate }: WorkoutEditorProps) {
  const workouts = useWorkouts();
  const sets = useTimers();

  const existing = useMemo(
    () => (id ? (workouts.find((w) => w.id === id) ?? null) : null),
    [id, workouts],
  );

  const isEdit = existing !== null;

  const [slotDrafts, setSlotDrafts] = useState<Array<SlotDraft>>(() =>
    slotsToDraft(existing?.slots ?? []),
  );

  const setsById = useMemo(() => {
    const map = new Map<string, SavedSet>();

    for (const set of sets) {
      map.set(set.id, set);
    }

    return map;
  }, [sets]);

  const sortedSets = useMemo(() => sets.toSorted((a, b) => b.updatedAt - a.updatedAt), [sets]);

  const defaultValues: EditorFormValues = {
    name: existing?.name ?? "",
    prepSec: existing?.prepSec ?? 10,
    repeats: existing?.repeats ?? 1,
  };

  const form = useForm({
    defaultValues,
    onSubmit: ({ value }) => {
      const slots: Array<Slot> = slotDrafts
        .filter((d) => setsById.has(d.setId))
        .map((d) => ({ setId: d.setId }));

      const name = value.name.trim();

      if (existing !== null) {
        updateWorkout(existing.id, {
          name,
          prepSec: value.prepSec,
          repeats: value.repeats,
          slots,
        });
      } else {
        createWorkout({
          name,
          prepSec: value.prepSec,
          repeats: value.repeats,
          slots,
        });
      }

      onClose();
    },
  });

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!next) {
        onClose();
      }
    },
    [onClose],
  );

  const handleSubmit = useCallback(
    (e: React.SubmitEvent<HTMLFormElement>) => {
      e.preventDefault();
      e.stopPropagation();
      void form.handleSubmit();
    },
    [form],
  );

  const handleRemoveSlot = useCallback((uid: string) => {
    setSlotDrafts((prev) => prev.filter((s) => s.uid !== uid));
  }, []);

  const handleAddSetFromPicker = useCallback((setId: string) => {
    setSlotDrafts((prev) => (prev.length >= MAX_SLOTS ? prev : [...prev, newSlotDraft(setId)]));
  }, []);

  const handleMoveSlot = useCallback((uid: string, offset: -1 | 1) => {
    setSlotDrafts((prev) => {
      const from = prev.findIndex((s) => s.uid === uid);
      const to = from + offset;

      if (from === -1 || to < 0 || to >= prev.length) {
        return prev;
      }

      return arrayMove(prev, from, to);
    });
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: dragActivationConstraint }),
    useSensor(TouchSensor, { activationConstraint: touchActivationConstraint }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;

    if (!over || active.id === over.id) {
      return;
    }

    setSlotDrafts((prev) => {
      const oldIdx = prev.findIndex((s) => s.uid === active.id);
      const newIdx = prev.findIndex((s) => s.uid === over.id);

      if (oldIdx === -1 || newIdx === -1) {
        return prev;
      }

      return arrayMove(prev, oldIdx, newIdx);
    });
  }, []);

  const handleGoCreateSet = useCallback(() => {
    onNavigate({ view: "edit", kind: "set", id: null });
  }, [onNavigate]);

  const formId = useId();

  const slotItemIds = useMemo(() => slotDrafts.map((s) => s.uid), [slotDrafts]);
  const hasMissing = slotDrafts.some((s) => !setsById.has(s.setId));
  const hasSlots = slotDrafts.length > 0;
  const slotsValid = hasSlots && !hasMissing && slotDrafts.length <= MAX_SLOTS;

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit workout" : "New workout"}</DialogTitle>
        </DialogHeader>

        {/* The sets section holds a nested dialog, so it sits outside the form; Save targets the form by id. */}
        <form id={formId} onSubmit={handleSubmit} className="space-y-4">
          <form.Field name="name" validators={nameValidators}>
            {(field) => <NameTextField field={field} />}
          </form.Field>

          <form.Field name="prepSec" validators={prepSecValidators}>
            {(field) => (
              <NumberField
                field={field}
                label="Prep (seconds)"
                description="A countdown before each set."
                step={5}
                min={0}
                max={60}
              />
            )}
          </form.Field>

          <form.Field name="repeats" validators={repeatsValidators}>
            {(field) => (
              <NumberField
                field={field}
                label="Repeats"
                description="Passes through the whole list of sets."
                step={1}
                min={1}
                max={99}
              />
            )}
          </form.Field>
        </form>

        <section aria-labelledby={`${formId}-sets`} className="space-y-1.5">
          <div className="flex items-center justify-between">
            <h3 id={`${formId}-sets`} className="text-xs leading-none">
              Sets
            </h3>

            {hasSlots ? (
              <span className="text-muted-foreground text-xs">
                {slotDrafts.length}/{MAX_SLOTS}
              </span>
            ) : null}
          </div>

          {hasSlots ? (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext items={slotItemIds} strategy={verticalListSortingStrategy}>
                <ul className="space-y-2">
                  {slotDrafts.map((slot, index) => (
                    <SortableSlotRow
                      key={slot.uid}
                      slot={slot}
                      position={index + 1}
                      count={slotDrafts.length}
                      set={setsById.get(slot.setId)}
                      onMove={handleMoveSlot}
                      onRemove={handleRemoveSlot}
                    />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          ) : (
            <SlotEmptyState hasAnySets={sets.length > 0} onCreateFirstSet={handleGoCreateSet} />
          )}

          <SetPicker
            sets={sortedSets}
            disabled={sets.length === 0 || slotDrafts.length >= MAX_SLOTS}
            onPick={handleAddSetFromPicker}
          />
        </section>

        <DialogFooter>
          <DialogClose size="sm">Cancel</DialogClose>

          <form.Subscribe selector={submitSelector}>
            {(state) => (
              <Button
                type="submit"
                form={formId}
                size="sm"
                focusableWhenDisabled
                disabled={!state.canSubmit || state.isSubmitting || !slotsValid}
              >
                Save
              </Button>
            )}
          </form.Subscribe>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
