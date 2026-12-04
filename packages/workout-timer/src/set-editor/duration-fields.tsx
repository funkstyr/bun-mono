import type { ReactNode } from "react";

import { NumberField } from "../form/number-field";
import type { NumberFieldApi } from "../form/number-field";

export function DurationFieldset({
  legend,
  hint,
  children,
}: {
  legend: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-xs leading-none">{legend}</legend>

      <p className="text-muted-foreground text-xs/relaxed">{hint}</p>

      <div className="flex flex-wrap items-end gap-x-3 gap-y-2">{children}</div>
    </fieldset>
  );
}

// Visibly "Minutes" under the "Active" legend, but named "Active Minutes", so all four are unique.
export function DurationPart({
  field,
  group,
  unit,
  max,
}: {
  field: NumberFieldApi;
  group: string;
  unit: "minutes" | "seconds";
  max: number;
}) {
  return (
    <NumberField
      field={field}
      label={
        <>
          <span className="sr-only">{group} </span>
          {unit === "minutes" ? "Minutes" : "Seconds"}
        </>
      }
      step={unit === "minutes" ? 1 : 5}
      min={0}
      max={max}
      showError={false}
      className="gap-1"
      labelClassName="text-muted-foreground"
    />
  );
}
