import { useCallback } from "react";
import type { JSX } from "react";

import { SegmentedControl, SegmentedControlItem } from "@bun-mono/core-ui/segmented-control";

import type { Side } from "./engine";

const isSide = (value: string): value is Side => value === "X" || value === "O";

export type SideSelectorProps = {
  value: Side;
  onChange: (next: Side) => void;
};

export function SideSelector({ value, onChange }: SideSelectorProps): JSX.Element {
  const onValueChange = useCallback(
    (next: string | null) => {
      if (next !== null && isSide(next)) {
        onChange(next);
      }
    },
    [onChange],
  );

  return (
    <SegmentedControl aria-label="Side" value={value} onValueChange={onValueChange}>
      <SegmentedControlItem value="X">X</SegmentedControlItem>
      <SegmentedControlItem value="O">O</SegmentedControlItem>
    </SegmentedControl>
  );
}
