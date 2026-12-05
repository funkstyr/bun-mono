import { useCallback, useState } from "react";
import type { JSX, ReactNode } from "react";

import { Button } from "@projects/core-ui/button";
import { GameAction } from "@projects/core-ui/game-header";
import { SegmentedControl, SegmentedControlItem } from "@projects/core-ui/segmented-control";

import { LogChatSheet } from "./log-sheet/log-chat-sheet";
import { soloMoment } from "./motion/table-moments";
import { usePlayMotion } from "./motion/use-play-motion";
import { useTributeMotion } from "./motion/use-tribute-motion";
import { PlayLog } from "./play-log";
import { SoloResults } from "./results/solo-results";
import { RoyaltyHeader } from "./royalty-header";
import { HumanSeat } from "./seat/human-seat";
import { OpponentSeat } from "./seat/opponent-seat";
import { SEATS } from "./seat/seat-utils";
import { usePassIndicator } from "./seat/use-pass-indicator";
import { SessionSummarySheet } from "./session-summary-sheet";
import type { StrategyName } from "./strategy";
import {
  TableAside,
  TableColumn,
  TableDock,
  TableFrame,
  TableLayout,
  TableStage,
} from "./table-layout";
import { TopHand } from "./top-hand";
import { tributeSeatRole } from "./tribute/tribute-bundle";
import { TributeDock } from "./tribute/tribute-dock";
import { TributePanel } from "./tribute/tribute-panel";
import { useRoyaltyGame } from "./use-game";
import type { TributeView } from "./use-game";
import { useVibrationCues } from "./vibrate/use-vibration-cues";
import { useVibratePref } from "./vibrate/vibrate-pref";
import { VibrateSetting } from "./vibrate/vibrate-setting";
import { soloTurnMoment } from "./vibrate/vibration-cue";

const asIs = (tribute: TributeView | null): TributeView | null => tribute;

const isTier = (value: string): value is StrategyName => value === "easy" || value === "hard";

type RoyaltyAppProps = {
  // The host page's own Game actions, after Restart and End session (the shared Royalty page's
  // Play with friends online, where the app has a Room backend).
  actions?: ReactNode;
};

export function RoyaltyApp({ actions }: RoyaltyAppProps = {}): JSX.Element {
  const {
    session,
    game: currentGame,
    finishedTitles,
    humanSeat,
    lastPassEvent,
    tribute: currentTribute,
    sessionSummary,
    onPlay,
    onPass,
    onAsk,
    onReturn,
    onEndSession,
    dismissSessionSummary,
    startSession,
    restart,
    nextGame,
  } = useRoyaltyGame({ mode: "play" });

  // The Table as drawn: a play lands a frame later, inside its view transition.
  const { shown: game, names } = usePlayMotion(currentGame, soloMoment, humanSeat);

  // The tribute as drawn: a hit lands a frame later, inside its view transition.
  const { shown: tribute, names: hit } = useTributeMotion(currentTribute, asIs, humanSeat);

  // Vibrate (when on) follows the game itself, not the Table as drawn.
  const { vibrate } = useVibratePref();

  useVibrationCues(soloTurnMoment(currentGame, currentTribute !== null), humanSeat, vibrate);

  const [tier, setTier] = useState<StrategyName>("easy");
  const isOver = finishedTitles !== null;
  const passingSeat = usePassIndicator(lastPassEvent);

  const pickTier = useCallback((value: string | null) => {
    if (value !== null && isTier(value)) {
      setTier(value);
    }
  }, []);

  const onStart = useCallback(() => startSession(tier), [startSession, tier]);

  const endSession = useCallback(() => {
    setTier("easy");
    onEndSession();
  }, [onEndSession]);

  if (session === null || game === null || humanSeat === null) {
    return (
      <>
        <RoyaltyHeader title="Royalty" actions={actions} />

        <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-6 px-4 pt-4 pb-8 sm:pt-6">
          <div className="flex w-full flex-col items-center gap-4 py-12">
            <p className="text-muted-foreground text-sm">No active session.</p>
            <div className="flex items-center gap-2">
              <SegmentedControl aria-label="Difficulty" value={tier} onValueChange={pickTier}>
                <SegmentedControlItem value="easy">Easy</SegmentedControlItem>
                <SegmentedControlItem value="hard">Hard</SegmentedControlItem>
              </SegmentedControl>
              <Button onClick={onStart}>Start a session</Button>
            </div>
          </div>
          {sessionSummary ? (
            <SessionSummarySheet summary={sessionSummary} onClose={dismissSessionSummary} />
          ) : null}
        </div>
      </>
    );
  }

  const opponentSeats = SEATS.filter((s) => s !== humanSeat);

  const logSheet = <LogChatSheet log={game.log} humanSeat={humanSeat} />;

  return (
    <>
      <RoyaltyHeader
        title="Royalty"
        status={`Game ${session.gameCount}`}
        actions={
          <>
            <GameAction onSelect={restart}>Restart</GameAction>

            <GameAction onSelect={endSession}>End session</GameAction>

            {actions}

            <VibrateSetting />
          </>
        }
      />

      <TableFrame>
        <TableLayout>
          <TableStage>
            <TableColumn>
              <div className="grid w-full grid-cols-3 gap-3 @max-[40rem]:gap-2">
                {opponentSeats.map((seat) => (
                  <OpponentSeat
                    key={seat}
                    seat={seat}
                    cardCount={
                      tribute === null ? game.players[seat].hand.length : tribute.hands[seat].length
                    }
                    active={!isOver && tribute === null && seat === game.turn}
                    finished={tribute === null && game.players[seat].finishedAt !== null}
                    passing={passingSeat === seat}
                    titles={finishedTitles}
                    named={names.seatStack === seat}
                    tribute={tributeSeatRole(tribute, seat)}
                    hitCard={hit.seatCard?.seat === seat ? hit.seatCard.card : null}
                  />
                ))}
              </div>

              {tribute ? (
                <TributePanel tribute={tribute} humanSeat={humanSeat} onAsk={onAsk} />
              ) : (
                <TopHand
                  top={game.trick.top}
                  lastPlayer={game.trick.lastPlayer}
                  viewerSeat={humanSeat}
                  namedCards={names.topCards}
                  namedRow={names.topRow}
                />
              )}

              {finishedTitles ? (
                <SoloResults
                  key={session.gameCount}
                  titles={finishedTitles}
                  humanSeat={humanSeat}
                  decided={tribute === null}
                  onNextGame={nextGame}
                />
              ) : null}
            </TableColumn>

            {/* In a tribute your hand stays in the dock: the cards of the next Game. */}
            {tribute ? (
              <TableDock>
                {logSheet}

                <TributeDock
                  tribute={tribute}
                  seat={humanSeat}
                  hand={tribute.hands[humanSeat]}
                  flyingCard={hit.fanCard}
                  onAsk={onAsk}
                  onReturn={onReturn}
                />
              </TableDock>
            ) : (
              <TableDock>
                {logSheet}

                <HumanSeat
                  seat={humanSeat}
                  hand={game.players[humanSeat].hand}
                  active={!isOver && humanSeat === game.turn}
                  top={game.trick.top}
                  lastPlayer={game.trick.lastPlayer}
                  finished={game.players[humanSeat].finishedAt !== null}
                  passing={passingSeat === humanSeat}
                  onPlay={onPlay}
                  onPass={onPass}
                  flying={names.fanCards}
                />
              </TableDock>
            )}
          </TableStage>

          <TableAside>
            <PlayLog log={game.log} humanSeat={humanSeat} />
          </TableAside>
        </TableLayout>

        {sessionSummary ? (
          <SessionSummarySheet summary={sessionSummary} onClose={dismissSessionSummary} />
        ) : null}
      </TableFrame>
    </>
  );
}
