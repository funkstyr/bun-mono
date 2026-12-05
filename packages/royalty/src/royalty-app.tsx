import { useCallback, useState } from "react";
import type { JSX } from "react";

import { Button } from "@projects/core-ui/button";
import { GameAction } from "@projects/core-ui/game-header";
import { SegmentedControl, SegmentedControlItem } from "@projects/core-ui/segmented-control";

import { PlayLog } from "./play-log";
import { SoloResults } from "./results/solo-results";
import { RoyaltyHeader } from "./royalty-header";
import { HumanSeat } from "./seat/human-seat";
import { OpponentSeat } from "./seat/opponent-seat";
import { SEATS } from "./seat/seat-utils";
import { usePassIndicator } from "./seat/use-pass-indicator";
import { SessionSummarySheet } from "./session-summary-sheet";
import type { StrategyName } from "./strategy";
import { TopHand } from "./top-hand";
import { TributePanel } from "./tribute/tribute-panel";
import { useRoyaltyGame } from "./use-game";

const isTier = (value: string): value is StrategyName => value === "easy" || value === "hard";

export function RoyaltyApp(): JSX.Element {
  const {
    session,
    game,
    finishedTitles,
    humanSeat,
    lastPassEvent,
    tribute,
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
        <RoyaltyHeader title="Royalty" />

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

  return (
    <>
      <RoyaltyHeader
        title="Royalty"
        status={`Game ${session.gameCount}`}
        actions={
          <>
            <GameAction onSelect={restart}>Restart</GameAction>

            <GameAction onSelect={endSession}>End session</GameAction>
          </>
        }
      />

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-4 pb-8 sm:pt-6">
        <div className="flex w-full flex-col gap-4 lg:flex-row lg:items-start">
          <div className="flex min-w-0 flex-1 flex-col items-center gap-6">
            <div className="grid w-full grid-cols-3 gap-3">
              {opponentSeats.map((seat) => (
                <OpponentSeat
                  key={seat}
                  seat={seat}
                  cardCount={game.players[seat].hand.length}
                  active={!isOver && tribute === null && seat === game.turn}
                  finished={game.players[seat].finishedAt !== null}
                  passing={passingSeat === seat}
                  titles={finishedTitles}
                />
              ))}
            </div>

            {tribute ? (
              <TributePanel
                tribute={tribute}
                humanSeat={humanSeat}
                onAsk={onAsk}
                onReturn={onReturn}
              />
            ) : (
              <>
                <TopHand
                  top={game.trick.top}
                  lastPlayer={game.trick.lastPlayer}
                  viewerSeat={humanSeat}
                />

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
                />
              </>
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
          </div>

          <aside className="w-full lg:sticky lg:top-4 lg:w-72 lg:shrink-0">
            <PlayLog log={game.log} humanSeat={humanSeat} />
          </aside>
        </div>

        {sessionSummary ? (
          <SessionSummarySheet summary={sessionSummary} onClose={dismissSessionSummary} />
        ) : null}
      </div>
    </>
  );
}
