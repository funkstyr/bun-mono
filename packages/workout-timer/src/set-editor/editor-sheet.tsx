import { useCallback } from "react";
import { useForm } from "@tanstack/react-form";

import { Button } from "@projects/core-ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@projects/core-ui/dialog";

import { FieldError } from "../form/field-error";
import { NameTextField } from "../form/name-text-field";
import { NumberField } from "../form/number-field";
import type { SetConfig } from "../schemas";
import { createSet, updateSet } from "../timer-store";
import { DurationFieldset, DurationPart } from "./duration-fields";
import {
  composedActiveError,
  composedRestError,
  validateActiveMin,
  validateActiveSecRem,
  validateName,
  validatePrepSec,
  validateRestMin,
  validateRestSecRem,
  validateRounds,
} from "./validators";

export type EditorInitialValues = {
  id?: string;
  name: string;
  config: SetConfig;
};

export type EditorSheetProps = {
  open: boolean;
  onClose: () => void;
  initialValues: EditorInitialValues | undefined;
};

type EditorFormValues = {
  name: string;
  rounds: number;
  prepSec: number;
  activeMin: number;
  activeSecRem: number;
  restMin: number;
  restSecRem: number;
};

const splitSec = (totalSec: number) => ({
  min: Math.floor(totalSec / 60),
  sec: totalSec % 60,
});

const defaultEditorValues = (initial?: EditorInitialValues): EditorFormValues => {
  if (!initial) {
    return {
      name: "",
      rounds: 5,
      prepSec: 5,
      activeMin: 0,
      activeSecRem: 30,
      restMin: 0,
      restSecRem: 10,
    };
  }

  const active = splitSec(initial.config.activeSec);
  const rest = splitSec(initial.config.restSec);

  return {
    name: initial.name,
    rounds: initial.config.rounds,
    prepSec: initial.config.prepSec,
    activeMin: active.min,
    activeSecRem: active.sec,
    restMin: rest.min,
    restSecRem: rest.sec,
  };
};

const nameValidators = { onChange: validateName, onBlur: validateName };
const roundsValidators = { onChange: validateRounds };
const prepSecValidators = { onChange: validatePrepSec };
const activeMinValidators = { onChange: validateActiveMin };
const activeSecRemValidators = { onChange: validateActiveSecRem };
const restMinValidators = { onChange: validateRestMin };
const restSecRemValidators = { onChange: validateRestSecRem };

const activeComposedSelector = (s: { values: { activeMin: number; activeSecRem: number } }) =>
  [s.values.activeMin, s.values.activeSecRem] as const;

const restComposedSelector = (s: { values: { restMin: number; restSecRem: number } }) =>
  [s.values.restMin, s.values.restSecRem] as const;

const submitSelector = (s: {
  canSubmit: boolean;
  isDirty: boolean;
  isSubmitting: boolean;
  values: { activeMin: number; activeSecRem: number; restMin: number; restSecRem: number };
}) => ({
  canSubmit: s.canSubmit,
  isDirty: s.isDirty,
  isSubmitting: s.isSubmitting,
  activeMin: s.values.activeMin,
  activeSecRem: s.values.activeSecRem,
  restMin: s.values.restMin,
  restSecRem: s.values.restSecRem,
});

export function EditorSheet({ open, onClose, initialValues }: EditorSheetProps) {
  const isEdit = Boolean(initialValues?.id);

  const form = useForm({
    defaultValues: defaultEditorValues(initialValues),
    onSubmit: ({ value }) => {
      const config: SetConfig = {
        rounds: value.rounds,
        prepSec: value.prepSec,
        activeSec: value.activeMin * 60 + value.activeSecRem,
        restSec: value.restMin * 60 + value.restSecRem,
      };

      const name = value.name.trim();

      if (isEdit && initialValues?.id) {
        updateSet(initialValues.id, { name, config });
      } else {
        createSet({ name, config });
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

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit set" : "New set"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <form.Field name="name" validators={nameValidators}>
            {(field) => <NameTextField field={field} />}
          </form.Field>

          <form.Field name="rounds" validators={roundsValidators}>
            {(field) => (
              <NumberField
                field={field}
                label="Rounds"
                description="How many times active and rest repeat."
                step={1}
                min={1}
                max={99}
              />
            )}
          </form.Field>

          <form.Field name="prepSec" validators={prepSecValidators}>
            {(field) => (
              <NumberField
                field={field}
                label="Prep (seconds)"
                description="A countdown before the first round."
                step={5}
                min={0}
                max={60}
              />
            )}
          </form.Field>

          <DurationFieldset legend="Active" hint="Work time in each round.">
            <form.Field name="activeMin" validators={activeMinValidators}>
              {(field) => <DurationPart field={field} group="Active" unit="minutes" max={60} />}
            </form.Field>

            <form.Field name="activeSecRem" validators={activeSecRemValidators}>
              {(field) => <DurationPart field={field} group="Active" unit="seconds" max={59} />}
            </form.Field>
          </DurationFieldset>

          <form.Subscribe selector={activeComposedSelector}>
            {([m, sec]) => <FieldError message={composedActiveError(m, sec)} />}
          </form.Subscribe>

          <DurationFieldset legend="Rest" hint="Break between rounds; none after the last.">
            <form.Field name="restMin" validators={restMinValidators}>
              {(field) => <DurationPart field={field} group="Rest" unit="minutes" max={60} />}
            </form.Field>

            <form.Field name="restSecRem" validators={restSecRemValidators}>
              {(field) => <DurationPart field={field} group="Rest" unit="seconds" max={59} />}
            </form.Field>
          </DurationFieldset>

          <form.Subscribe selector={restComposedSelector}>
            {([m, sec]) => <FieldError message={composedRestError(m, sec)} />}
          </form.Subscribe>

          <DialogFooter>
            <DialogClose size="sm">Cancel</DialogClose>

            <form.Subscribe selector={submitSelector}>
              {(state) => {
                const composedInvalid =
                  composedActiveError(state.activeMin, state.activeSecRem) !== undefined ||
                  composedRestError(state.restMin, state.restSecRem) !== undefined;

                const disabled =
                  !state.canSubmit || !state.isDirty || state.isSubmitting || composedInvalid;

                return (
                  <Button type="submit" size="sm" focusableWhenDisabled disabled={disabled}>
                    Save
                  </Button>
                );
              }}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
