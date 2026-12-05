import { cardText } from "../card/card-labels";
import type { Card, Seat } from "../engine";
import { SEAT_NAME } from "../seat/seat-utils";
import type { ShownTribute, TributeRole } from "./tribute-bundle";

// One ask's outcome: the asker named `card`, and the target held it (a hit, handed over) or not.
export type TributeStep = { kind: "hit" | "miss"; card: Card; asker: Seat; target: Seat };

// The asker's title and the target's, by whose tribute it is.
const TITLES: Record<TributeRole, { asker: string; target: string }> = {
  king: { asker: "King", target: "Joker" },
  queen: { asker: "Queen", target: "3rd" },
};

const cards = (n: number): string => (n === 1 ? "a card" : `${n} cards`);

// The tribute in words, for everyone at the Table: "West (King) asks East (Joker) for a card —
// 0 of 2 received", then "West (King) returns 2 cards to East (Joker)". The viewer's own Seat
// is "You" (or "you" as the one asked), and the verb agrees.
export function tributeHeadline({ role, current }: ShownTribute, viewer: Seat | null): string {
  const titles = TITLES[role];
  const youAsk = current.asker === viewer;
  const asker = `${youAsk ? "You" : SEAT_NAME[current.asker]} (${titles.asker})`;
  const target = `${current.target === viewer ? "you" : SEAT_NAME[current.target]} (${titles.target})`;

  if (current.phase === "ask") {
    const progress = `${current.received.length} of ${current.cardsToReceive} received`;

    return `${asker} ${youAsk ? "ask" : "asks"} ${target} for a card — ${progress}`;
  }

  if (current.returnsRemaining === 0) {
    return `${asker} returned ${cards(current.received.length)} to ${target}`;
  }

  return `${asker} ${youAsk ? "return" : "returns"} ${cards(current.returnsRemaining)} to ${target}`;
}

// The latest ask's outcome in words: "Hit: East hands over 2♥", "Miss: you have no A♠".
export function tributeOutcome(step: TributeStep, viewer: Seat | null): string {
  const you = step.target === viewer;
  const target = you ? "you" : SEAT_NAME[step.target];
  const card = cardText(step.card);

  if (step.kind === "hit") {
    return `Hit: ${target} ${you ? "hand" : "hands"} over ${card}`;
  }

  return `Miss: ${target} ${you ? "have" : "has"} no ${card}`;
}

// The ask that turned `prev` into `next`, or null when the change wasn't one ask (a return, the
// Queen's tribute taking over from the King's, a tribute starting or ending).
export function lastTributeStep(
  prev: ShownTribute | null,
  next: ShownTribute | null,
): TributeStep | null {
  if (prev === null || next === null || prev.role !== next.role) {
    return null;
  }

  const { asker, target, received, missed } = next.current;
  const hit = received.at(-1);
  const miss = missed.at(-1);

  if (received.length === prev.current.received.length + 1 && hit !== undefined) {
    return { kind: "hit", card: hit, asker, target };
  }

  if (missed.length === prev.current.missed.length + 1 && miss !== undefined) {
    return { kind: "miss", card: miss, asker, target };
  }

  return null;
}
