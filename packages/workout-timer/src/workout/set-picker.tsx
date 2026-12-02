import { useCallback } from "react";
import { PlusIcon } from "lucide-react";

import { Button } from "@projects/core-ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@projects/core-ui/dialog";

import type { SavedSet } from "../schemas";
import { setSummary } from "./set-summary";

function PickerRow({ set, onPick }: { set: SavedSet; onPick: (setId: string) => void }) {
  const handleClick = useCallback(() => onPick(set.id), [onPick, set.id]);

  return (
    <Button
      variant="outline"
      aria-label={`Add ${set.name}`}
      onClick={handleClick}
      className="h-auto w-full flex-col items-start gap-0 px-3 py-2 text-left whitespace-normal"
    >
      <span className="text-sm font-medium">{set.name}</span>

      <span className="text-muted-foreground text-xs font-normal">{setSummary(set)}</span>
    </Button>
  );
}

// Nested in the workout editor: each press appends a set, and the picker stays open for more.
export function SetPicker({
  sets,
  disabled,
  onPick,
}: {
  sets: ReadonlyArray<SavedSet>;
  disabled: boolean;
  onPick: (setId: string) => void;
}) {
  return (
    <Dialog>
      <DialogTrigger variant="outline" size="sm" disabled={disabled} className="w-full">
        <PlusIcon aria-hidden="true" /> Add set
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Choose sets</DialogTitle>

          <DialogDescription>Each one you pick goes to the end of the workout.</DialogDescription>
        </DialogHeader>

        <ul className="max-h-80 space-y-2 overflow-y-auto">
          {sets.map((set) => (
            <li key={set.id}>
              <PickerRow set={set} onPick={onPick} />
            </li>
          ))}
        </ul>

        <DialogFooter>
          <DialogClose variant="default" size="sm">
            Done
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
