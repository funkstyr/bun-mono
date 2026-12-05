import { useSyncExternalStore } from "react";
import type { JSX } from "react";

import { Button } from "@projects/core-ui/button";
import { GameAction } from "@projects/core-ui/game-header";

import { LogChatSheet } from "./log-sheet/log-chat-sheet";
import { soloMoment } from "./motion/table-moments";
import { usePlayMotion } from "./motion/use-play-motion";
import { PlayLog } from "./play-log";
import { RoyaltyHeader } from "./royalty-header";
import { OpponentSeat } from "./seat/opponent-seat";
import { SEATS } from "./seat/seat-utils";
import { usePassIndicator } from "./seat/use-pass-indicator";
import { SimPanel } from "./sim/sim-panel";
import {
  TableAside,
  TableColumn,
  TableDock,
  TableFrame,
  TableLayout,
  TableStage,
  TableStrip,
} from "./table-layout";
import { TopHand } from "./top-hand";
import { TributeReadout } from "./tribute/tribute-readout";
import { useRoyaltyGame } from "./use-game";

const TITLE = "Royalty — Watch";

export function RoyaltyWatch(): JSX.Element {
  const simEnabled = useSyncExternalStore(subscribeToUrl, readSimFromUrl, serverSimSnapshot);

  if (simEnabled) {
    return <SimPanel />;
  }

  return <VisualViewer />;
}

function VisualViewer(): JSX.Element {
  const {
    session,
    game: currentGame,
    finishedTitles,
    lastPassEvent,
    tribute,
    restart,
  } = useRoyaltyGame({ mode: "watch" });

  // The Table as drawn: a play lands a frame later, inside its view transition.
  const { shown: game, names } = usePlayMotion(currentGame, soloMoment, null);

  const passingSeat = usePassIndicator(lastPassEvent);

  if (session === null || game === null) {
    return (
      <>
        <RoyaltyHeader title={TITLE} />

        <TableFrame>
          <div className="flex w-full flex-col items-center gap-4 py-12">
            <p className="text-muted-foreground text-sm">No watch session.</p>
            <Button onClick={restart}>Start watch</Button>
          </div>
        </TableFrame>
      </>
    );
  }

  return (
    <>
      <RoyaltyHeader
        title={TITLE}
        status={`Game ${session.gameCount}`}
        actions={
          <>
            <GameAction onSelect={restart}>Restart</GameAction>
          </>
        }
      />

      <TableFrame>
        <TableLayout>
          <TableStage>
            <TableColumn>
              <TableStrip spectating>
                {SEATS.map((seat) => (
                  <OpponentSeat
                    key={seat}
                    seat={seat}
                    cardCount={game.players[seat].hand.length}
                    active={finishedTitles === null && tribute === null && seat === game.turn}
                    finished={game.players[seat].finishedAt !== null}
                    passing={passingSeat === seat}
                    titles={finishedTitles}
                    named={names.seatStack === seat}
                  />
                ))}
              </TableStrip>

              {tribute ? (
                <TributeReadout tribute={tribute} />
              ) : (
                <TopHand
                  top={game.trick.top}
                  lastPlayer={game.trick.lastPlayer}
                  viewerSeat={null}
                  namedCards={names.topCards}
                  namedRow={names.topRow}
                />
              )}
            </TableColumn>

            {/* No Seat here, so no hand: the dock holds only the ticker. */}
            <TableDock>
              <LogChatSheet log={game.log} humanSeat={null} />
            </TableDock>
          </TableStage>

          <TableAside>
            <PlayLog log={game.log} humanSeat={null} />
          </TableAside>
        </TableLayout>
      </TableFrame>
    </>
  );
}

function subscribeToUrl(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);

  return () => window.removeEventListener("popstate", onChange);
}

function serverSimSnapshot(): boolean {
  return false;
}

function readSimFromUrl(): boolean {
  const sim = new URLSearchParams(window.location.search).get("sim");

  return sim !== null && sim !== "";
}
