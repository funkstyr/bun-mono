import type { JSX } from "react";

import { CardGrid } from "../card/card-grid";
import type { Card, Seat } from "../engine";
import { AskHistory } from "./ask-history";
import { ReturnSelector } from "./return-selector";
import type { ShownTribute } from "./tribute-bundle";
import { TributeStatus } from "./tribute-status";

type TributePanelProps = {
  tribute: ShownTribute;
  humanSeat: Seat;
  onAsk: (card: Card) => void;
  onReturn: (cards: ReadonlyArray<Card>) => void;
};

export function TributePanel({
  tribute,
  humanSeat,
  onAsk,
  onReturn,
}: TributePanelProps): JSX.Element {
  const { current, askerHand, targetHand } = tribute;
  const isHumanAsker = current.asker === humanSeat;
  const isHumanTarget = current.target === humanSeat;

  return (
    <section className="border-border flex w-full flex-col gap-3 rounded-md border-2 border-dashed p-4">
      <TributeStatus tribute={tribute} humanSeat={humanSeat} />

      <CardGrid
        askerHand={isHumanTarget ? targetHand : askerHand}
        missed={current.missed}
        received={current.received}
        interactive={isHumanAsker && current.phase === "ask"}
        onPick={onAsk}
        viewerIsTarget={isHumanTarget}
      />

      {current.phase === "return" && current.returnsRemaining > 0 && isHumanAsker ? (
        <ReturnSelector
          hand={askerHand}
          target={current.target}
          returnsRemaining={current.returnsRemaining}
          onReturn={onReturn}
        />
      ) : null}

      {current.received.length > 0 || current.missed.length > 0 ? (
        <AskHistory received={current.received} missed={current.missed} />
      ) : null}
    </section>
  );
}
