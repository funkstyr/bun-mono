import { useMemo } from "react";
import type { JSX } from "react";

import { HandListbox } from "../card/hand-listbox";
import type { Card, Seat } from "../engine";
import { SEAT_NAME } from "../seat/seat-utils";
import { AskPicker } from "./ask-picker";
import { ReturnSelector } from "./return-selector";
import type { ShownTribute } from "./tribute-bundle";

type TributeDockProps = {
  tribute: ShownTribute;
  seat: Seat;
  // Your cards for the next Game, as the tribute has left them so far.
  hand: ReadonlyArray<Card>;
  // A card of yours named for a hit's view transition (leaving your fan, or landing in it).
  flyingCard: string | null;
  onAsk: (card: Card) => void;
  onReturn: (cards: ReadonlyArray<Card>) => void;
};

const NO_KEYS: Array<string> = [];

const NONE_FLYING: ReadonlySet<string> = new Set();

function ignore(): void {}

function always(): boolean {
  return true;
}

// Your part of the Table during a tribute: your hand stays in the dock, as a fan. Asking on a
// phone, the rank-then-suit picker sits above it (wider, the 52-card grid on the Table is the
// picker); returning, you pick the cards from the fan.
export function TributeDock({
  tribute,
  seat,
  hand,
  flyingCard,
  onAsk,
  onReturn,
}: TributeDockProps): JSX.Element {
  const { current, askerHand } = tribute;
  const asking = current.asker === seat;

  if (asking && current.phase === "return" && current.returnsRemaining > 0) {
    return (
      <ReturnSelector
        hand={hand}
        returnable={askerHand}
        target={current.target}
        returnsRemaining={current.returnsRemaining}
        onReturn={onReturn}
        flying={flyingSet(flyingCard)}
      />
    );
  }

  return (
    <>
      {asking && current.phase === "ask" ? (
        <div className="@min-[40rem]:hidden">
          <AskPicker current={current} askerHand={askerHand} onAsk={onAsk} />
        </div>
      ) : null}

      <WaitingHand tribute={tribute} seat={seat} hand={hand} flyingCard={flyingCard} />
    </>
  );
}

const flyingCache = new Map<string, ReadonlySet<string>>();

// One card's name for a view transition, as a set the fan reads (the same set for the same card).
function flyingSet(card: string | null): ReadonlySet<string> {
  if (card === null) {
    return NONE_FLYING;
  }

  const cached = flyingCache.get(card) ?? new Set([card]);

  flyingCache.set(card, cached);

  return cached;
}

type WaitingHandProps = Pick<TributeDockProps, "tribute" | "seat" | "hand" | "flyingCard">;

// Your hand while the tribute needs nothing of it: shown, nothing to pick.
function WaitingHand({ tribute, seat, hand, flyingCard }: WaitingHandProps): JSX.Element {
  const label = useMemo(() => <HandLabel tribute={tribute} seat={seat} />, [tribute, seat]);

  return (
    <section
      aria-label="Your seat"
      className="border-border flex w-full flex-col gap-2 rounded-md border p-3 @max-[40rem]:p-2"
    >
      <HandListbox
        label={label}
        hand={hand}
        selectedKeys={NO_KEYS}
        onSelectedKeysChange={ignore}
        isDisabled={always}
        fan
        flying={flyingSet(flyingCard)}
      />
    </section>
  );
}

// The hand's label: whose cards they are and what the tribute wants of you, if anything.
function HandLabel({ tribute, seat }: { tribute: ShownTribute; seat: Seat }): JSX.Element {
  const { asker, target, phase } = tribute.current;

  const line =
    asker === seat && phase === "ask"
      ? "Your ask"
      : target === seat && phase === "ask"
        ? `${SEAT_NAME[asker]} asks you for cards`
        : "Next Game";

  return (
    <>
      <span>Your hand</span>

      <span className="text-muted-foreground">·</span>

      <span className="text-muted-foreground text-xs">{line}</span>
    </>
  );
}
