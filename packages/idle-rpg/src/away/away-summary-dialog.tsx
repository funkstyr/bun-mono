import { useCallback } from "react";
import type { JSX } from "react";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bun-mono/core-ui/dialog";

import { stopReasonLabel } from "../active-action/stop-reason-label";
import { ITEM_NAMES } from "../content/items";
import { SKILL_NAMES } from "../content/skills";
import type { AwaySummary } from "../engine/away-summary";
import { formatXp } from "../format";

type AwaySummaryDialogProps = {
  summary: AwaySummary;
  onClose: () => void;
};

export function AwaySummaryDialog({ summary, onClose }: AwaySummaryDialogProps): JSX.Element {
  const onOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        onClose();
      }
    },
    [onClose],
  );

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">Away Summary</DialogTitle>
        </DialogHeader>

        <ul className="grid gap-1 text-sm">
          {summary.gained.map(({ item, count }) => (
            <li key={`gained-${item}`}>
              +{count} {ITEM_NAMES[item]}
            </li>
          ))}

          {summary.spent.map(({ item, count }) => (
            <li key={`spent-${item}`} className="text-muted-foreground">
              −{count} {ITEM_NAMES[item]}
            </li>
          ))}

          {summary.xp.map(({ skill, xp }) => (
            <li key={`xp-${skill}`}>
              +{formatXp(xp)} {SKILL_NAMES[skill]} XP
            </li>
          ))}
        </ul>

        {summary.stopReason === null ? null : (
          <p className="text-sm font-medium">{stopReasonLabel(summary.stopReason)}</p>
        )}

        <DialogFooter>
          <DialogClose>Continue</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
