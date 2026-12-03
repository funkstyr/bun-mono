import { useCallback } from "react";
import type { JSX, ReactNode } from "react";

import { SegmentedControl, SegmentedControlItem } from "./segmented-control";

export type Choice<T extends string> = { value: T; label: ReactNode };

export type ChoiceControlProps<T extends string> = {
  "aria-label": string;
  options: ReadonlyArray<Choice<T>>;
  value: T;
  // Omit to show the choice without letting anyone change it.
  onChange?: ((next: T) => void) | undefined;
  className?: string;
};

// A SegmentedControl over a fixed list of typed options: `onChange` gets one of
// the options' values back, never a raw string.
export function ChoiceControl<T extends string>({
  options,
  value,
  onChange,
  ...props
}: ChoiceControlProps<T>): JSX.Element {
  const onValueChange = useCallback(
    (next: string | null) => {
      const picked = options.find((option) => option.value === next);

      if (picked !== undefined) {
        onChange?.(picked.value);
      }
    },
    [options, onChange],
  );

  return (
    <SegmentedControl
      {...props}
      value={value}
      onValueChange={onValueChange}
      readOnly={onChange === undefined}
    >
      {options.map((option) => (
        <SegmentedControlItem key={option.value} value={option.value}>
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
