import type { JSX } from "react";

import { ChoiceControl } from "@projects/core-ui/choice-control";

import type { Side } from "./engine";

const SIDES: ReadonlyArray<{ value: Side; label: string }> = [
  { value: "X", label: "X" },
  { value: "O", label: "O" },
];

export type SideSelectorProps = {
  value: Side;
  onChange: (next: Side) => void;
};

export function SideSelector({ value, onChange }: SideSelectorProps): JSX.Element {
  return <ChoiceControl aria-label="Side" options={SIDES} value={value} onChange={onChange} />;
}
