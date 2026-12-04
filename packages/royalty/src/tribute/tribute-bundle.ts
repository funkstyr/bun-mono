import { cardKey } from "../card/card-labels";
import { tributeComplete } from "../engine";
import type { Card, GameState, TributeState } from "../engine";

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
