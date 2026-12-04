import type { JSX } from "react";

import { ChoiceControl } from "@projects/core-ui/choice-control";

import type { Difficulty } from "./engine";

const DIFFICULTIES: ReadonlyArray<{ value: Difficulty; label: string }> = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];

export type DifficultySelectorProps = {
  value: Difficulty;
  onChange: ((next: Difficulty) => void) | undefined;
};

export function DifficultySelector({ value, onChange }: DifficultySelectorProps): JSX.Element {
  return (
    <ChoiceControl
      aria-label="Difficulty"
      options={DIFFICULTIES}
      value={value}
      onChange={onChange}
    />
  );
}
