import type { JSX } from "react";

import { Meter } from "@projects/core-ui/meter";

import type { Seat, Title } from "../engine";
import { SeatBadge } from "./seat-badge";
import { SEAT_NAME, TITLE_LABEL } from "./seat-utils";

const CARDS_PER_HAND = 13;

const cardsLeftLabel = (count: number): string => `${count} card${count === 1 ? "" : "s"} left`;

type OpponentSeatProps = {
  seat: Seat;
  cardCount: number;
  active: boolean;
  finished: boolean;
  passing: boolean;
  titles: Record<Seat, Title> | null;
  // The viewer's own Seat (a Room shows every Seat in this row).
  you?: boolean;
};

export function OpponentSeat({
  seat,
  cardCount,
  active,
  finished,
  passing,
  titles,
  you = false,
}: OpponentSeatProps): JSX.Element {
  const title = titles?.[seat] ?? null;
  const name = you ? "You" : SEAT_NAME[seat];

  // The card count is a meter named with the seat's state: "East, Queen, their turn".
  const status = [
    name,
    title ? TITLE_LABEL[title] : finished ? "finished" : null,
    active ? "their turn" : null,
    passing ? "passed" : null,
  ]
    .filter((part) => part !== null)
    .join(", ");

  return (
    <section
      className={[
        "relative flex flex-col items-center gap-1 rounded-md border p-3",
        active ? "border-primary bg-primary/5" : "border-border",
        finished ? "opacity-60" : "",
      ].join(" ")}
    >
      <header className="flex w-full items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-medium">
          <SeatBadge seat={seat} />
          {name}
          {title ? <span className="text-muted-foreground">{TITLE_LABEL[title]}</span> : null}
          {finished && !title ? <span className="text-muted-foreground">finished</span> : null}
        </span>

        {active ? (
          <span className="text-primary text-[10px] font-semibold uppercase">Turn</span>
        ) : null}
      </header>
      <Meter
        aria-label={status}
        value={cardCount}
        max={CARDS_PER_HAND}
        getValueLabel={cardsLeftLabel}
        className="flex items-center gap-2"
      >
        <div className="bg-muted border-border h-10 w-7 rounded border" aria-hidden="true" />
        <span className="text-sm font-semibold tabular-nums">{cardCount}</span>
      </Meter>

      {passing ? (
        <span className="bg-foreground text-background absolute -top-2 right-2 rounded px-2 py-0.5 text-[10px] font-semibold uppercase shadow">
          Pass
        </span>
      ) : null}
    </section>
  );
}
