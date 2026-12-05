import type { JSX } from "react";

import { Meter } from "@projects/core-ui/meter";

import type { Seat } from "../engine";
import { tributeHeadline, tributeOutcome } from "./tribute-banner";
import type { TributeStep } from "./tribute-banner";
import type { ShownTribute } from "./tribute-bundle";

type TributeStatusProps = {
  tribute: ShownTribute;
  humanSeat: Seat | null;
  // The latest ask, said as a hit or a miss.
  last: TributeStep | null;
};

// The tribute's banner, for everyone at the Table: who asks whom and how many cards have come
// in, in words, with the latest ask's outcome. It doubles as a meter of cards received, so an
// agent reads the same sentence.
export function TributeStatus({ tribute, humanSeat, last }: TributeStatusProps): JSX.Element {
  const { current, role } = tribute;
  const roleLabel = role === "king" ? "King" : "Queen";
  const headline = tributeHeadline(tribute, humanSeat);

  return (
    <Meter
      aria-label={`${roleLabel} tribute: ${headline}`}
      value={current.received.length}
      max={current.cardsToReceive}
      className="flex flex-col gap-1.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="bg-primary/10 text-primary rounded px-2 py-0.5 text-xs font-semibold uppercase">
          {roleLabel} tribute
        </span>

        <span aria-live="polite" className="text-xs font-medium">
          {last === null ? null : tributeOutcome(last, humanSeat)}
        </span>
      </div>

      <p className="text-sm font-medium text-balance">{headline}</p>
    </Meter>
  );
}
