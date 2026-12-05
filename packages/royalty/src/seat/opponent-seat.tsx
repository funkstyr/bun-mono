import { useMemo } from "react";
import type { CSSProperties, JSX } from "react";

import { Meter } from "@projects/core-ui/meter";
import { viewTransitionName } from "@projects/core-ui/view-transition";

import type { Seat, Title } from "../engine";
import type { TributeSeatRole } from "../tribute/tribute-bundle";
import { SeatBadge } from "./seat-badge";
import { SEAT_NAME, TITLE_LABEL } from "./seat-utils";

const CARDS_PER_HAND = 13;

// A Seat's tag's look. On a phone it sits on the tile's top edge.
const TAG =
  "text-primary text-[10px] font-semibold uppercase rounded @max-[40rem]:absolute @max-[40rem]:-top-2 @max-[40rem]:left-1.5 @max-[40rem]:px-1.5 @max-[40rem]:py-0.5 @max-[40rem]:shadow";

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
  // Names the Seat's card stack for a view transition: a play leaving it, or a won Trick
  // coming back to it.
  named?: boolean;
  // The Seat's part in the tribute in progress: asking, or being asked. Highlighted in the strip.
  tribute?: TributeSeatRole | null;
  // A Tribute hit's card (by key), named on the Seat's card stack as it leaves or arrives.
  hitCard?: string | null;
};

const TRIBUTE_TAG: Record<TributeSeatRole, string> = { asker: "Asks", target: "Asked" };

const TRIBUTE_STATUS: Record<TributeSeatRole, string> = {
  asker: "asking for cards",
  target: "being asked",
};

// The Seat to play: a ring at every width and a pulse around it (styles.css); under reduced
// motion, just the ring. The two Seats in a tribute: a quieter ring, no pulse.
function highlightClass(active: boolean, tribute: TributeSeatRole | null): string {
  if (active) {
    return "border-primary bg-primary/5 ring-primary royalty-turn-pulse ring-2";
  }

  return tribute === null ? "border-border" : "border-primary bg-primary/5 ring-primary/50 ring-2";
}

// The card stack's view-transition name: a Tribute hit's card passing through it, or the Seat's
// own while a play leaves it or a won Trick comes back.
function stackStyleOf(
  seat: Seat,
  named: boolean,
  hitCard: string | null,
): CSSProperties | undefined {
  if (hitCard !== null) {
    return { viewTransitionName: viewTransitionName("card", hitCard) };
  }

  return named ? { viewTransitionName: viewTransitionName("seat", seat) } : undefined;
}

export function OpponentSeat({
  seat,
  cardCount,
  active,
  finished,
  passing,
  titles,
  you = false,
  named = false,
  tribute = null,
  hitCard = null,
}: OpponentSeatProps): JSX.Element {
  const stackStyle = useMemo(() => stackStyleOf(seat, named, hitCard), [hitCard, named, seat]);

  const title = titles?.[seat] ?? null;
  const name = you ? "You" : SEAT_NAME[seat];

  // The card count is a meter named with the seat's state: "East, Queen, their turn".
  const status = [
    name,
    title ? TITLE_LABEL[title] : finished ? "finished" : null,
    active ? "their turn" : null,
    passing ? "passed" : null,
    tribute === null ? null : TRIBUTE_STATUS[tribute],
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
        highlightClass(active, tribute),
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

        <SeatTag active={active} tribute={tribute} />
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

// The tag on a Seat: "Turn" on the Seat to play, or its part in a tribute ("Asks", "Asked").
function SeatTag({
  active,
  tribute,
}: {
  active: boolean;
  tribute: TributeSeatRole | null;
}): JSX.Element | null {
  if (active) {
    return (
      <span className={`${TAG} @max-[40rem]:bg-primary @max-[40rem]:text-primary-foreground`}>
        Turn
      </span>
    );
  }

  return tribute === null ? null : (
    <span className={`${TAG} bg-background ring-primary px-1.5 ring-1`}>
      {TRIBUTE_TAG[tribute]}
    </span>
  );
}
