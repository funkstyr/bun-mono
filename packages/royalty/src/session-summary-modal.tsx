import type { JSX, ReactNode } from "react";
import { useCallback } from "react";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@projects/core-ui/dialog";

import type { SessionSummary } from "./storage";

type SessionSummaryModalProps = {
  summary: SessionSummary;
  onClose: () => void;
  // Shown beside Done (a Room's Play again or Join the next game).
  children?: ReactNode;
};

export function SessionSummaryModal({
  summary,
  onClose,
  children,
}: SessionSummaryModalProps): JSX.Element {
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
          <DialogTitle className="text-xl font-semibold">Session summary</DialogTitle>
        </DialogHeader>

        <ul className="flex flex-col gap-1 text-sm">
          <li className="flex items-center justify-between">
            <span>Games played</span>
            <span className="font-semibold tabular-nums">{summary.gamesPlayed}</span>
          </li>

          <li className="flex items-center justify-between">
            <span>King</span>
            <span className="font-semibold tabular-nums">{summary.roleCounts.king}</span>
          </li>

          <li className="flex items-center justify-between">
            <span>Queen</span>
            <span className="font-semibold tabular-nums">{summary.roleCounts.queen}</span>
          </li>

          <li className="flex items-center justify-between">
            <span>3rd</span>
            <span className="font-semibold tabular-nums">{summary.roleCounts.third}</span>
          </li>

          <li className="flex items-center justify-between">
            <span>Joker</span>
            <span className="font-semibold tabular-nums">{summary.roleCounts.joker}</span>
          </li>
        </ul>

        <DialogFooter>
          {children}
          <DialogClose variant={children === undefined ? "default" : "outline"}>Done</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
