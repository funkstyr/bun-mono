import { askCard, returnCards } from "../engine";
import type { Card, TributeState } from "../engine";
import {
  currentRoleAndTribute,
  effectiveAskerHand,
  effectiveTargetHand,
  withTributeUpdated,
} from "../use-game-helpers";
import type { HookState, TributeBundle } from "../use-game-helpers";

export type TributeView = {
  king: TributeState;
  queen: TributeState;
  current: TributeState;
  role: "king" | "queen";
  askerHand: ReadonlyArray<Card>;
  targetHand: ReadonlyArray<Card>;
};

// The tribute in progress as the table shows it, or null once both are done.
export function tributeViewOf(bundle: TributeBundle): TributeView | null {
  const active = currentRoleAndTribute(bundle);

  if (active === null) {
    return null;
  }

  return {
    king: bundle.king,
    queen: bundle.queen,
    current: active.tribute,
    role: active.role,
    askerHand: effectiveAskerHand(bundle.fresh, active.tribute),
    targetHand: effectiveTargetHand(bundle.fresh, active.tribute),
  };
}

// Applies the human's tribute move, if a tribute is in `phase` with the human asking.
function humanTributeMove(
  s: HookState,
  phase: TributeState["phase"],
  move: (tribute: TributeState, bundle: TributeBundle) => TributeState,
): HookState {
  if (s.session === null) {
    return s;
  }

  const t = s.session.tribute;

  if (t === null) {
    return s;
  }

  const seat = s.session.humanSeat;

  if (seat === null) {
    return s;
  }

  const active = currentRoleAndTribute(t);

  if (active === null) {
    return s;
  }

  if (active.tribute.phase !== phase) {
    return s;
  }

  if (active.tribute.asker !== seat) {
    return s;
  }

  const next = move(active.tribute, t);

  if (next === active.tribute) {
    return s;
  }

  return {
    ...s,
    session: {
      ...s.session,
      tribute: withTributeUpdated(t, active.role, next),
    },
  };
}

export function humanAsk(s: HookState, card: Card): HookState {
  return humanTributeMove(
    s,
    "ask",
    (tribute, bundle) => askCard(tribute, card, effectiveTargetHand(bundle.fresh, tribute)).state,
  );
}

export function humanReturn(s: HookState, cards: ReadonlyArray<Card>): HookState {
  return humanTributeMove(s, "return", (tribute) => returnCards(tribute, cards));
}
