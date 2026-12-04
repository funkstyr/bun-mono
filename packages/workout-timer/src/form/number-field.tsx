import { useCallback } from "react";
import type { ReactNode } from "react";

import { Field, FieldDescription, FieldError, FieldLabel } from "@projects/core-ui/field";
import { NumberInput } from "@projects/core-ui/number-input";

import { firstStringError } from "./form-utils";

export type NumberFieldApi = {
  name: string;
  state: { value: number; meta: { errors: ReadonlyArray<string | null | undefined> } };
  handleBlur: () => void;
  handleChange: (value: number) => void;
};

export type NumberFieldProps = {
  field: NumberFieldApi;
  label: ReactNode;
  // A short hint under the input, read with it by screen readers.
  description?: string;
  step: number;
  min: number;
  max: number;
  labelClassName?: string;
  className?: string;
  // Composite fields (min + sec) show one shared message below the pair instead.
  showError?: boolean;
};

export function NumberField({
  field,
  label,
  description,
  step,
  min,
  max,
  labelClassName,
  className,
  showError = true,
}: NumberFieldProps) {
  const errorMsg = firstStringError(field.state.meta.errors);

  // An emptied input is null; NaN keeps the validators' "required" path.
  const onValueChange = useCallback(
    (value: number | null) => field.handleChange(value ?? Number.NaN),
    [field],
  );

  return (
    <Field name={field.name} invalid={errorMsg !== undefined} className={className}>
      <FieldLabel className={labelClassName}>{label}</FieldLabel>

      <NumberInput
        value={Number.isFinite(field.state.value) ? field.state.value : null}
        onValueChange={onValueChange}
        onBlur={field.handleBlur}
        step={step}
        min={min}
        max={max}
      />

      {description === undefined ? null : <FieldDescription>{description}</FieldDescription>}

      {showError && errorMsg !== undefined ? <FieldError match>{errorMsg}</FieldError> : null}
    </Field>
  );
}
