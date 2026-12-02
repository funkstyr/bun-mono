import { useCallback, useMemo } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVerticalIcon, MoreVerticalIcon } from "lucide-react";

import { Button } from "@projects/core-ui/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@projects/core-ui/menu";
import { cn } from "@projects/core-ui/utils";

import type { SavedSet } from "../schemas";
import { setSummary } from "./set-summary";
import type { SlotDraft } from "./slot-draft";

export function SortableSlotRow({
  slot,
  position,
  count,
  set,
  onMove,
  onRemove,
}: {
  slot: SlotDraft;
  position: number;
  count: number;
  set: SavedSet | undefined;
  onMove: (uid: string, offset: -1 | 1) => void;
  onRemove: (uid: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: slot.uid,
  });

  const style = useMemo<React.CSSProperties>(
    () => ({
      transform: CSS.Transform.toString(transform),
      transition,
    }),
    [transform, transition],
  );

  const moveUp = useCallback(() => onMove(slot.uid, -1), [onMove, slot.uid]);

  const moveDown = useCallback(() => onMove(slot.uid, 1), [onMove, slot.uid]);

  const remove = useCallback(() => onRemove(slot.uid), [onRemove, slot.uid]);

  const missing = !set;

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={cn(
        "bg-card flex items-center gap-2 rounded-md border px-2 py-2",
        isDragging && "opacity-60",
        missing && "border-destructive/60",
      )}
    >
      {/* Pointer and keyboard drag; the actions menu offers the same moves to everyone else. */}
      <button
        type="button"
        className="text-muted-foreground hover:text-foreground cursor-grab touch-none active:cursor-grabbing"
        aria-label="Drag to reorder"
        {...attributes}
        {...listeners}
      >
        <GripVerticalIcon className="size-4" />
      </button>

      <div className="min-w-0 flex-1">
        {missing ? (
          <p className="text-destructive text-sm">⚠ missing — remove</p>
        ) : (
          <>
            <p className="truncate text-sm font-medium">{set.name}</p>
            <p className="text-muted-foreground truncate text-xs">{setSummary(set)}</p>
          </>
        )}
      </div>

      <Menu>
        <MenuTrigger
          variant="ghost"
          size="icon-sm"
          aria-label={`Actions for set ${position}, ${set?.name ?? "missing"}`}
        >
          <MoreVerticalIcon aria-hidden="true" />
        </MenuTrigger>

        <MenuContent>
          <MenuItem disabled={position === 1} onSelect={moveUp}>
            Move up
          </MenuItem>
          <MenuItem disabled={position === count} onSelect={moveDown}>
            Move down
          </MenuItem>
          <MenuItem destructive onSelect={remove}>
            Remove
          </MenuItem>
        </MenuContent>
      </Menu>
    </li>
  );
}

export function SlotEmptyState({
  hasAnySets,
  onCreateFirstSet,
}: {
  hasAnySets: boolean;
  onCreateFirstSet: () => void;
}) {
  return (
    <div className="text-muted-foreground rounded-md border border-dashed px-3 py-6 text-center text-sm">
      {hasAnySets ? (
        <p>No sets yet — use &quot;Add set&quot; below.</p>
      ) : (
        <Button variant="link" onClick={onCreateFirstSet}>
          Create your first set →
        </Button>
      )}
    </div>
  );
}
