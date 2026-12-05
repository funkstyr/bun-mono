import { cardKey } from "../card/card-labels";
import { compareCards, tributeComplete } from "../engine";
import type { Card, GameState, Seat, TributeState } from "../engine";

// Both tributes between two Games, and the next Game's deal (`fresh`, from
// `freshSeed`) they are asked against. Pure: solo's hook and the Room's
// reducer both run a tribute through these.
export type TributeBundle = {
  king: TributeState;
  queen: TributeState;
  fresh: GameState;
  freshSeed: number;
};

export type TributeRole = "king" | "queen";

// A tribute as the tribute panel draws it: whose it is, its state, and the
// viewer's own cards as asker or target (empty when they're neither).
export type ShownTribute = {
  role: TributeRole;
  current: TributeState;
  askerHand: ReadonlyArray<Card>;
  targetHand: ReadonlyArray<Card>;
};

// The target's cards as the asker can still ask for them: the deal, less any
// already handed over.
export function effectiveTargetHand(fresh: GameState, t: TributeState): ReadonlyArray<Card> {
  const receivedKeys = new Set(t.received.map(cardKey));

  return fresh.players[t.target].hand.filter((c) => !receivedKeys.has(cardKey(c)));
}

// The asker's own dealt cards they can still return.
export function effectiveAskerHand(fresh: GameState, t: TributeState): ReadonlyArray<Card> {
  const returnedKeys = new Set(t.returned.map(cardKey));

  return fresh.players[t.asker].hand.filter((c) => !returnedKeys.has(cardKey(c)));
}

// The tribute in progress: the King's until it is complete, then the Queen's.
export function currentRoleAndTribute(
  bundle: TributeBundle,
): { role: TributeRole; tribute: TributeState } | null {
  if (!tributeComplete(bundle.king)) {
    return { role: "king", tribute: bundle.king };
  }

  if (!tributeComplete(bundle.queen)) {
    return { role: "queen", tribute: bundle.queen };
  }

  return null;
}

export function withTributeUpdated(
  bundle: TributeBundle,
  role: TributeRole,
  next: TributeState,
): TributeBundle {
  return role === "king" ? { ...bundle, king: next } : { ...bundle, queen: next };
}

// Every Seat's cards for the next Game as the tributes have left them so far: the deal, with each
// card received moved to its asker and each card returned moved back to the target. Pure; a
// Room's Table carries the same from `finalizeTribute`.
export function tributeHands(bundle: TributeBundle): Record<Seat, ReadonlyArray<Card>> {
  const hands = bundle.fresh.players.map((p) => [...p.hand]);

  const move = (card: Card, from: Seat, to: Seat): void => {
    const source = hands[from];
    const i = source?.findIndex((c) => cardKey(c) === cardKey(card)) ?? -1;

    if (source === undefined || i === -1) {
      return;
    }

    source.splice(i, 1);
    hands[to]?.push(card);
  };

  for (const t of [bundle.king, bundle.queen]) {
    for (const card of t.received) {
      move(card, t.target, t.asker);
    }

    for (const card of t.returned) {
      move(card, t.asker, t.target);
    }
  }

  const sorted = (seat: Seat): ReadonlyArray<Card> => (hands[seat] ?? []).toSorted(compareCards);

  return { 0: sorted(0), 1: sorted(1), 2: sorted(2), 3: sorted(3) };
}

// A Seat's part in the tribute in progress: the one asking, the one asked, or neither.
export type TributeSeatRole = "asker" | "target";

export function tributeSeatRole(t: ShownTribute | null, seat: Seat): TributeSeatRole | null {
  if (t === null) {
    return null;
  }

  if (t.current.asker === seat) {
    return "asker";
  }

  return t.current.target === seat ? "target" : null;
}
