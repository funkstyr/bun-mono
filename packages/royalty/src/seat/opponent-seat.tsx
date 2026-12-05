import { useMemo } from "react";
import type { CSSProperties, JSX } from "react";

import { Meter } from "@projects/core-ui/meter";
import { viewTransitionName } from "@projects/core-ui/view-transition";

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
  // The Seat's card stack is named for a view transition: a play leaving it, or a Trick won coming back.
  named?: boolean;
};

export function OpponentSeat({
  seat,
  cardCount,
  active,
  finished,
  passing,
  titles,
  you = false,
  named = false,
}: OpponentSeatProps): JSX.Element {
  const stackStyle = useMemo(
    (): CSSProperties | undefined =>
      named ? { viewTransitionName: viewTransitionName("seat", seat) } : undefined,
    [named, seat],
  );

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
      data-turn={active ? "" : undefined}
      className={[
        "relative flex flex-col items-center gap-1 rounded-md border p-3",
        // A phone's strip tile: tighter, and a ring on the Seat to play.
        "@max-[40rem]:min-w-0 @max-[40rem]:gap-0.5 @max-[40rem]:px-1.5 @max-[40rem]:pt-2.5 @max-[40rem]:pb-1.5",
        // The Seat to play: a ring at every width, and a pulse around it (styles.css; still under
        // reduced motion, where the ring stays).
        active
          ? "border-primary bg-primary/5 ring-primary royalty-turn-pulse ring-2"
          : "border-border",
        finished ? "opacity-60" : "",
      ].join(" ")}
    >
      <header className="flex w-full items-center justify-between @max-[40rem]:justify-center">
        <span className="flex items-center gap-1.5 text-xs font-medium @max-[40rem]:min-w-0 @max-[40rem]:flex-wrap @max-[40rem]:justify-center @max-[40rem]:gap-x-1 @max-[40rem]:gap-y-0">
          <SeatBadge seat={seat} />
          {name}
          {title ? <span className="text-muted-foreground">{TITLE_LABEL[title]}</span> : null}
          {finished && !title ? <span className="text-muted-foreground">finished</span> : null}
        </span>

        {active ? (
          <span className="text-primary @max-[40rem]:bg-primary @max-[40rem]:text-primary-foreground text-[10px] font-semibold uppercase @max-[40rem]:absolute @max-[40rem]:-top-2 @max-[40rem]:left-1.5 @max-[40rem]:rounded @max-[40rem]:px-1.5 @max-[40rem]:py-0.5 @max-[40rem]:shadow">
            Turn
          </span>
        ) : null}
      </header>
      <Meter
        aria-label={status}
        value={cardCount}
        max={CARDS_PER_HAND}
        getValueLabel={cardsLeftLabel}
        className="flex items-center gap-2"
      >
        <div
          className="bg-muted border-border h-10 w-7 rounded border @max-[40rem]:h-6 @max-[40rem]:w-4"
          style={stackStyle}
          aria-hidden="true"
        />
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
