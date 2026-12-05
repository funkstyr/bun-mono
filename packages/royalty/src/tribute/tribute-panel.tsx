import type { JSX } from "react";

import { CardGrid } from "../card/card-grid";
import type { Card, Seat } from "../engine";
import { AskHistory } from "./ask-history";
import type { ShownTribute } from "./tribute-bundle";
import { TributeStatus } from "./tribute-status";
import { useLastTributeStep } from "./use-last-tribute-step";

type TributePanelProps = {
  tribute: ShownTribute;
  // Yours, or null for a Spectator (a Room's, or Watch).
  humanSeat: Seat | null;
  onAsk?: (card: Card) => void;
};

const EMPTY_HAND: ReadonlyArray<Card> = [];

function noop(): void {}

// The tribute on the Table, for everyone: the banner, then the 52-card grid at 640px of game area
// and wider (the asker picks from it; a phone's asker picks rank then suit in the dock instead),
// then the hits and misses so far.
export function TributePanel({ tribute, humanSeat, onAsk = noop }: TributePanelProps): JSX.Element {
  const { current, askerHand, targetHand } = tribute;
  const isHumanAsker = humanSeat !== null && current.asker === humanSeat;
  const isHumanTarget = humanSeat !== null && current.target === humanSeat;
  const last = useLastTributeStep(tribute);

  return (
    <section className="border-border flex w-full flex-col gap-3 rounded-md border-2 border-dashed p-4 @max-[40rem]:flex-1 @max-[40rem]:justify-center @max-[40rem]:p-3">
      <TributeStatus tribute={tribute} humanSeat={humanSeat} last={last} />

      <div className="@max-[40rem]:hidden">
        <CardGrid
          askerHand={isHumanTarget ? targetHand : humanSeat === null ? EMPTY_HAND : askerHand}
          missed={current.missed}
          received={current.received}
          interactive={isHumanAsker && current.phase === "ask"}
          onPick={onAsk}
          viewerIsTarget={isHumanTarget}
        />
      </div>

      {current.received.length > 0 || current.missed.length > 0 ? (
        <AskHistory received={current.received} missed={current.missed} />
      ) : null}
    </section>
  );
}
