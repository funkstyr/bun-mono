import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import { cardKey } from "../card/card-labels";
import type { Card, TributeState } from "../engine";
import type { ShownTribute } from "../tribute/tribute-bundle";

const NO_CARDS: ReadonlyArray<Card> = [];

// The tribute in a Room's Table, as solo's tribute panel draws it. Hits and
// misses come from the public attempts; the only cards the viewer sees are
// their own, as asker (to dim what they hold) or as target.
export function roomTributeView(table: StateSnapshotPayload): ShownTribute | null {
  const tribute = table.tribute;

  if (table.phase !== "tribute" || tribute === null || tribute === undefined) {
    return null;
  }

  const attempts = tribute.previousAttempts.map(({ hit, ...card }) => ({ card, hit }));
  const received = attempts.filter((a) => a.hit).map((a) => a.card);
  const missed = attempts.filter((a) => !a.hit).map((a) => a.card);
  const hand = table.myHand ?? NO_CARDS;
  const receivedKeys = new Set(received.map(cardKey));

  const current: TributeState = {
    asker: tribute.whoseAsk,
    target: tribute.target,
    cardsToReceive: tribute.cardsToReceive,
    capRemaining: tribute.askCap - tribute.asksUsed,
    received,
    missed,
    returned: [],
    phase: tribute.step,
    returnsRemaining: tribute.returnsRemaining,
  };

  return {
    role: tribute.role,
    current,
    askerHand:
      table.mySeat === tribute.whoseAsk
        ? hand.filter((card) => !receivedKeys.has(cardKey(card)))
        : NO_CARDS,
    targetHand: table.mySeat === tribute.target ? hand : NO_CARDS,
  };
}
