import type { JSX } from "react";

import { Meter } from "@projects/core-ui/meter";

import type { Seat } from "../engine";
import type { TributeView } from "./tribute-moves";

type TributeStatusProps = {
  tribute: TributeView;
  humanSeat: Seat | null;
};

const seatName = (seat: Seat, humanSeat: Seat | null): string =>
  seat === humanSeat ? `Seat ${seat} (you)` : `Seat ${seat}`;

// The tribute header doubles as a meter of cards received, so an agent reads who asks whom
// and how far along it is.
export function TributeStatus({ tribute, humanSeat }: TributeStatusProps): JSX.Element {
  const { current, role } = tribute;
  const roleLabel = role === "king" ? "King" : "Queen";

  const phaseLabel =
    current.phase === "ask"
      ? `Asking — ${current.received.length}/${current.cardsToReceive} received`
      : current.returnsRemaining === 0
        ? "Complete"
        : `Returning — ${current.returnsRemaining} card${current.returnsRemaining === 1 ? "" : "s"}`;

  const asker = seatName(current.asker, humanSeat);
  const target = seatName(current.target, humanSeat);

  return (
    <Meter
      aria-label={`${roleLabel} tribute: ${asker} asks ${target}. ${phaseLabel}`}
      value={current.received.length}
      max={current.cardsToReceive}
      className="flex flex-wrap items-center justify-between gap-2"
    >
      <div className="flex items-center gap-2">
        <span className="bg-primary/10 text-primary rounded px-2 py-0.5 text-xs font-semibold uppercase">
          {roleLabel} tribute
        </span>

        <span className="text-muted-foreground text-xs">
          Asker: {asker} → Target: {target}
        </span>
      </div>

      <span className="text-xs font-medium">{phaseLabel}</span>
    </Meter>
  );
}
