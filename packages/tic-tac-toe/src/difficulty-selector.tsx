import { useCallback } from "react";
import type { JSX } from "react";

import { SegmentedControl, SegmentedControlItem } from "@bun-mono/core-ui/segmented-control";

import type { Difficulty } from "./engine";

const DIFFICULTIES: ReadonlyArray<{ value: Difficulty; label: string }> = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];

const isDifficulty = (value: string): value is Difficulty =>
  DIFFICULTIES.some((d) => d.value === value);

export type DifficultySelectorProps = {
  value: Difficulty;
  onChange: ((next: Difficulty) => void) | undefined;
};

export function DifficultySelector({ value, onChange }: DifficultySelectorProps): JSX.Element {
  const onValueChange = useCallback(
    (next: string | null) => {
      if (next !== null && isDifficulty(next)) {
        onChange?.(next);
      }
    },
    [onChange],
  );

  return (
    <SegmentedControl
      aria-label="Difficulty"
      value={value}
      onValueChange={onValueChange}
      readOnly={onChange === undefined}
    >
      {DIFFICULTIES.map((d) => (
        <SegmentedControlItem key={d.value} value={d.value}>
          {d.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
