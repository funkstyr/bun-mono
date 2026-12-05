import type { JSX, ReactNode } from "react";
import { useCallback } from "react";

import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle } from "@projects/core-ui/sheet";

import type { SessionSummary } from "./storage";

type SessionSummarySheetProps = {
  summary: SessionSummary;
  onClose: () => void;
  // Shown beside Done (a Room's Play again or Join the next game).
  children?: ReactNode;
};

// The end of a session (solo's End session, or a Room its host closed), in the same bottom
// sheet as a Game's results: a dialog named "Session summary", so an agent reads the counts.
export function SessionSummarySheet({
  summary,
  onClose,
  children,
}: SessionSummarySheetProps): JSX.Element {
  const onOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        onClose();
      }
    },
    [onClose],
  );

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent className="gap-4">
        <SheetHeader>
          <SheetTitle className="text-xl font-semibold">Session summary</SheetTitle>
        </SheetHeader>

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

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <SheetClose variant={children === undefined ? "default" : "outline"}>Done</SheetClose>

          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}
