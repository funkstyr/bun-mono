import { cardKey } from "../card/card-labels";
import type { Hand, Seat } from "../engine";

// What the Table shows that motion follows: the top Hand, who played it, and whether a Game is
// being played (not dealt yet, not over, no Tribute). Solo and Rooms both reduce to it.
export type TableMoment = {
  inPlay: boolean;
  top: Hand | null;
  lastPlayer: Seat | null;
};

// One change at the Table worth animating.
// - `play`: a Seat played `cards` (card keys). From your hand (`fromHand`) each card flies from
//   the fan to the Table; from anyone else the Hand comes out of their Seat in the strip.
// - `clear`: the Trick was won by `seat` and the Table cleared for a new lead: the last Hand
//   goes back to the winner's Seat.
export type PlayMotion =
  | { kind: "play"; seat: Seat; cards: ReadonlyArray<string>; fromHand: boolean }
  | { kind: "clear"; seat: Seat };

// Which elements carry a `view-transition-name`, before the change (the old snapshot) or once
// it is drawn (the new one). A name must be unique while the transition runs, so only what
// moves is named.
export type MotionNames = {
  // Cards in your fan, by card key, named `card-<key>`.
  fanCards: ReadonlySet<string>;
  // A Seat's card stack in the strip, named `seat-<n>`.
  seatStack: Seat | null;
  // Each card of the top Hand named `card-<key>`.
  topCards: boolean;
  // The top Hand's row of cards as one, named `seat-<n>`.
  topRow: Seat | null;
};

export type MotionPhase = "before" | "after";

const NO_CARDS: ReadonlySet<string> = new Set();

export const NO_NAMES: MotionNames = {
  fanCards: NO_CARDS,
  seatStack: null,
  topCards: false,
  topRow: null,
};

function handKeys(hand: Hand): ReadonlyArray<string> {
  return hand.cards.map(cardKey);
}

function sameHand(a: Hand, b: Hand): boolean {
  const keys = handKeys(a);

  return keys.length === b.cards.length && handKeys(b).every((key, i) => key === keys[i]);
}

// The motion from one Table to the next, or null when nothing should move: a new deal, the end
// of a Game, a pass, or the Table unchanged. `viewerSeat` is yours (null for a Spectator).
export function playMotion(
  prev: TableMoment,
  next: TableMoment,
  viewerSeat: Seat | null,
): PlayMotion | null {
  if (!prev.inPlay || !next.inPlay) {
    return null;
  }

  if (next.top !== null && next.lastPlayer !== null) {
    if (prev.top !== null && sameHand(prev.top, next.top)) {
      return null;
    }

    return {
      kind: "play",
      seat: next.lastPlayer,
      cards: handKeys(next.top),
      fromHand: next.lastPlayer === viewerSeat,
    };
  }

  if (prev.top !== null && next.top === null && prev.lastPlayer !== null) {
    return { kind: "clear", seat: prev.lastPlayer };
  }

  return null;
}

// The names a motion puts on the Table, on each side of the change.
export function motionNames(motion: PlayMotion, phase: MotionPhase): MotionNames {
  if (motion.kind === "clear") {
    return phase === "before"
      ? { ...NO_NAMES, topRow: motion.seat }
      : { ...NO_NAMES, seatStack: motion.seat };
  }

  if (motion.fromHand) {
    return phase === "before"
      ? { ...NO_NAMES, fanCards: new Set(motion.cards) }
      : { ...NO_NAMES, topCards: true };
  }

  return phase === "before"
    ? { ...NO_NAMES, seatStack: motion.seat }
    : { ...NO_NAMES, topRow: motion.seat };
}
