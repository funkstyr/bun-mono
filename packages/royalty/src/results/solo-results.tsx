import { useCallback, useState } from "react";
import type { JSX } from "react";

import { Button } from "@projects/core-ui/button";

import type { Seat, Title } from "../engine";
import { ResultsSheet } from "./results-sheet";

type SoloResultsProps = {
  titles: Readonly<Record<Seat, Title>>;
  humanSeat: Seat;
  // Until Next game opens the Tribute; the sheet then closes.
  decided: boolean;
  onNextGame: () => void;
};

// Solo's end of a Game: the results sheet, which waits for Next game. Closed, it leaves
// Next game and a way back to the results on the Table. Keyed by the Game, so each Game's
// results open afresh.
export function SoloResults({
  titles,
  humanSeat,
  decided,
  onNextGame,
}: SoloResultsProps): JSX.Element {
  const [closed, setClosed] = useState(false);

  const onOpenChange = useCallback((open: boolean) => setClosed(!open), []);

  const reopen = useCallback(() => setClosed(false), []);

  return (
    <>
      {decided && closed ? (
        // After your Seat on a wide Table, as before the phone layout put it above the dock.
        <div className="flex flex-wrap items-center justify-center gap-2 @min-[40rem]:order-last">
          <Button variant="outline" onClick={reopen}>
            Results
          </Button>

          <Button onClick={onNextGame}>Next game</Button>
        </div>
      ) : null}

      <ResultsSheet
        titles={titles}
        viewer={humanSeat}
        open={decided && !closed}
        onOpenChange={onOpenChange}
      >
        <Button className="self-stretch" onClick={onNextGame}>
          Next game
        </Button>
      </ResultsSheet>
    </>
  );
}
