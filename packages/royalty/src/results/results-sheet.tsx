import type { JSX, ReactNode } from "react";

import { Confetti } from "@projects/core-ui/confetti";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@projects/core-ui/sheet";

import type { Seat, Title } from "../engine";
import { SeatBadge } from "../seat/seat-badge";
import { seatName, TITLE_LABEL } from "../seat/seat-utils";
import { celebrationFor, celebrationLine, nextTributeLine, resultRows } from "./results";
import type { Celebration } from "./results";

type ResultsSheetProps = {
  titles: Readonly<Record<Seat, Title>>;
  // The viewer's Seat, or null for a Spectator: no row of theirs, no celebration.
  viewer: Seat | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Under the results: the Room's countdown to the next deal, solo's Next game.
  children?: ReactNode;
};

// The end of a Game, in solo and in Rooms: the places revealed King first, the viewer's own
// row highlighted, what the finish means for the next Tribute, and a celebration that fits
// it. A modal Sheet (a dialog named "Game over"), so an agent reads every Seat's place.
export function ResultsSheet({
  titles,
  viewer,
  open,
  onOpenChange,
  children,
}: ResultsSheetProps): JSX.Element {
  const viewerTitle = viewer === null ? null : titles[viewer];
  const celebration = celebrationFor(viewerTitle);
  const line = celebrationLine(viewerTitle);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="gap-4">
        <CelebrationBurst celebration={celebration} />

        <SheetHeader>
          <SheetTitle className="text-xl font-semibold">Game over</SheetTitle>

          {line === null ? null : (
            <p
              className={
                celebration === "confetti"
                  ? "text-primary text-sm font-semibold"
                  : "text-muted-foreground text-sm"
              }
            >
              {line}
            </p>
          )}
        </SheetHeader>

        <ol aria-label="Places" className="flex flex-col gap-1 text-sm">
          {resultRows(titles, viewer).map((row, index) => (
            <li
              key={row.seat}
              aria-current={row.you ? "true" : undefined}
              className={[
                REVEAL_ORDER[index],
                "results-reveal flex min-h-9 items-center justify-between gap-3 rounded-md px-2",
                row.you ? "bg-primary/10 ring-primary/40 font-semibold ring-1" : "",
              ].join(" ")}
            >
              <span className="flex items-center gap-2">
                <SeatBadge seat={row.seat} />
                {seatName(row.seat, viewer)}
              </span>

              <span className="font-semibold">{TITLE_LABEL[row.title]}</span>
            </li>
          ))}
        </ol>

        <p className="text-sm">{nextTributeLine(titles, viewer)}</p>

        {children}
      </SheetContent>
    </Sheet>
  );
}

// Each place's turn in the reveal (styles.css staggers `.results-reveal` by it).
const REVEAL_ORDER = [
  "[--reveal-index:0]",
  "[--reveal-index:1]",
  "[--reveal-index:2]",
  "[--reveal-index:3]",
] as const;

// Where each sparkle sits above the sheet, and its turn.
const SPARKLES = [
  "left-[12%] -top-3 [--sparkle-index:0]",
  "left-[30%] top-2 [--sparkle-index:1]",
  "left-[70%] -top-2 [--sparkle-index:2]",
  "left-[88%] top-3 [--sparkle-index:3]",
] as const;

// King: confetti over the screen, rising from the sheet's bottom corners. Queen: a few
// sparkles above the sheet, on the motion tokens (so none under reduced motion). Anyone else
// gets their line only.
function CelebrationBurst({ celebration }: { celebration: Celebration }): JSX.Element | null {
  if (celebration === "confetti") {
    return (
      <div
        aria-hidden
        data-testid="king-confetti"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-dvh"
      >
        <Confetti />
      </div>
    );
  }

  if (celebration === "sparkle") {
    return (
      <div
        aria-hidden
        data-testid="queen-sparkle"
        className="pointer-events-none absolute inset-x-0 top-0 h-8 motion-reduce:hidden"
      >
        {SPARKLES.map((at) => (
          <span key={at} className={`queen-sparkle text-primary absolute text-lg ${at}`}>
            ✦
          </span>
        ))}
      </div>
    );
  }

  return null;
}
