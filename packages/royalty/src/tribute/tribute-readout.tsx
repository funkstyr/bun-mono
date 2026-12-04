import type { JSX } from "react";

import { CardGrid } from "../card/card-grid";
import type { Card } from "../engine";
import { AskHistory } from "./ask-history";
import type { ShownTribute } from "./tribute-bundle";
import { TributeStatus } from "./tribute-status";

type TributeReadoutProps = {
  tribute: ShownTribute;
};

const EMPTY_HAND: ReadonlyArray<Card> = [];

export function TributeReadout({ tribute }: TributeReadoutProps): JSX.Element {
  const { current } = tribute;

  return (
    <section className="border-border flex w-full flex-col gap-3 rounded-md border-2 border-dashed p-4">
      <TributeStatus tribute={tribute} humanSeat={null} />

      <CardGrid
        askerHand={EMPTY_HAND}
        missed={current.missed}
        received={current.received}
        interactive={false}
        onPick={noop}
        viewerIsTarget={false}
      />

      {current.received.length > 0 || current.missed.length > 0 ? (
        <AskHistory received={current.received} missed={current.missed} />
      ) : null}
    </section>
  );
}

function noop(): void {}
