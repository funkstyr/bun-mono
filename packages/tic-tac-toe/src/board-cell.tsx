import { useCallback } from "react";
import type { JSX } from "react";

import { Button } from "@projects/core-ui/button";
import { cn } from "@projects/core-ui/utils";

import type { Cell } from "./engine";

const HIGHLIGHT_CLASSES = {
  win: "bg-primary text-primary-foreground border-primary",
  loss: "bg-muted text-muted-foreground border-muted",
} as const;

type BoardCellProps = {
  index: number;
  value: Cell;
  disabled: boolean;
  highlight: keyof typeof HIGHLIGHT_CLASSES | null;
  onClick: (index: number) => void;
};

export function BoardCell({
  index,
  value,
  disabled,
  highlight,
  onClick,
}: BoardCellProps): JSX.Element {
  const handleClick = useCallback(() => onClick(index), [onClick, index]);

  const highlightClass = highlight === null ? "" : HIGHLIGHT_CLASSES[highlight];

  // The name carries the mark, so an agent reads the board from the cells alone.
  return (
    <Button
      variant="outline"
      aria-label={`Cell ${index + 1}${value ? `, ${value}` : ", empty"}`}
      disabled={disabled}
      onClick={handleClick}
      className={cn(
        "bg-background aspect-square h-auto rounded-md text-4xl font-bold disabled:opacity-100",
        highlightClass,
      )}
    >
      {value ?? ""}
    </Button>
  );
}
