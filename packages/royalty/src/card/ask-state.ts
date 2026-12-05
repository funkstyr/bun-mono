import { SUIT_ORDER } from "../engine";
import type { Card, Rank } from "../engine";
import { cardKey } from "./card-labels";

// What the asker in a Tribute knows about a card: already handed over, already asked for and
// missed, in their own hand, or still worth an ask. The 52-card grid and the phone's
// rank-then-suit picker both cross out every card that isn't `open`.
export type AskState = "received" | "missed" | "held" | "open";

type AskKnowledge = {
  askerHand: ReadonlyArray<Card>;
  missed: ReadonlyArray<Card>;
  received: ReadonlyArray<Card>;
};

export function askStates({ askerHand, missed, received }: AskKnowledge): (card: Card) => AskState {
  const receivedKeys = new Set(received.map(cardKey));
  const missedKeys = new Set(missed.map(cardKey));
  const heldKeys = new Set(askerHand.map(cardKey));

  return (card) => {
    const key = cardKey(card);

    if (receivedKeys.has(key)) {
      return "received";
    }

    if (missedKeys.has(key)) {
      return "missed";
    }

    return heldKeys.has(key) ? "held" : "open";
  };
}

// True when every suit of `rank` is known, so the rank itself is crossed out.
export function rankAllKnown(states: (card: Card) => AskState, rank: Rank): boolean {
  return SUIT_ORDER.every((suit) => states({ rank, suit }) !== "open");
}
