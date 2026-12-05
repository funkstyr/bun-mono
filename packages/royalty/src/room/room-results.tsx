import { useCallback, useState } from "react";
import type { JSX } from "react";

import { Button } from "@projects/core-ui/button";
import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import { ROOM_BETWEEN_GAMES_MS } from "../engine";
import { NextDealCountdown } from "../results/next-deal-countdown";
import { ResultsSheet } from "../results/results-sheet";
import { nextDealExpected } from "./results-view";

// A Room's end of a Game: the results sheet, open while the Game stands decided, with a bar
// counting down to the next deal. The deal closes it; a viewer can close it sooner and bring
// it back. Keyed by the Game (`key={gameNumber}`), so each Game's results open afresh.
export function RoomResults({ table }: { table: StateSnapshotPayload }): JSX.Element | null {
  const [closedEarly, setClosedEarly] = useState(false);

  const onOpenChange = useCallback((open: boolean) => setClosedEarly(!open), []);

  const reopen = useCallback(() => setClosedEarly(false), []);

  if (table.titles === null) {
    return null;
  }

  const decided = table.phase === "between_games";
  const dealing = nextDealExpected(table);

  return (
    <>
      {decided && closedEarly ? (
        <div className="flex flex-wrap items-center justify-center gap-3">
          {dealing ? <p className="text-muted-foreground text-sm">Next Game starting…</p> : null}

          <Button size="sm" variant="outline" onClick={reopen}>
            Results
          </Button>
        </div>
      ) : null}

      <ResultsSheet
        titles={table.titles}
        viewer={table.mySeat}
        open={decided && !closedEarly}
        onOpenChange={onOpenChange}
      >
        {dealing ? <NextDealCountdown totalMs={ROOM_BETWEEN_GAMES_MS} /> : null}
      </ResultsSheet>
    </>
  );
}
