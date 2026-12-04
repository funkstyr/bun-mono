import { cardKey } from "./card/card-labels";
import { ALL_SEATS, dealGame, tributeComplete } from "./engine";
import type { Card, GameState, Seat, TributeState } from "./engine";
import { emptyLifetime, emptyRoleCounts, load } from "./storage";
import type { LifetimeBlob, SessionBlob, SessionSummary } from "./storage";
import type { StrategyName } from "./strategy";

export type TributeBundle = {
  king: TributeState;
  queen: TributeState;
  fresh: GameState;
  freshSeed: number;
};

type RoyaltyState = {
  session: SessionBlob | null;
  lifetime: LifetimeBlob;
};

export type PassEvent = { seat: Seat; key: number };

// Everything `useRoyaltyGame` holds; each move is a pure `(HookState) => HookState`.
export type HookState = RoyaltyState & {
  lastPassEvent: PassEvent | null;
  sessionSummary: SessionSummary | null;
};

export function initialHookState(mode: "play" | "watch"): HookState {
  return { ...loadInitial(mode), lastPassEvent: null, sessionSummary: null };
}

export function nextPassEvent(previous: PassEvent | null, seat: Seat): PassEvent {
  return { seat, key: (previous?.key ?? 0) + 1 };
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 0x7f_ff_ff_ff);
}

function pickHumanSeat(): Seat {
  return ALL_SEATS[Math.floor(Math.random() * ALL_SEATS.length)] ?? 0;
}

export function effectiveTargetHand(fresh: GameState, t: TributeState): ReadonlyArray<Card> {
  const receivedKeys = new Set(t.received.map(cardKey));

  return fresh.players[t.target].hand.filter((c) => !receivedKeys.has(cardKey(c)));
}

export function effectiveAskerHand(fresh: GameState, t: TributeState): ReadonlyArray<Card> {
  const returnedKeys = new Set(t.returned.map(cardKey));

  return fresh.players[t.asker].hand.filter((c) => !returnedKeys.has(cardKey(c)));
}

export function newPlaySession(tier: StrategyName = "easy"): SessionBlob {
  const seed = randomSeed();
  const humanSeat = pickHumanSeat();

  return {
    humanSeat,
    seed,
    game: dealGame(seed, "three-of-clubs-holder"),
    tribute: null,
    titlesFromLastGame: null,
    gameCount: 1,
    sessionRoleCounts: emptyRoleCounts(),
    strategies: strategiesForPlay(humanSeat, tier),
  };
}

export function newWatchSession(): SessionBlob {
  const seed = randomSeed();

  return {
    humanSeat: null,
    seed,
    game: dealGame(seed, "three-of-clubs-holder"),
    tribute: null,
    titlesFromLastGame: null,
    gameCount: 1,
    sessionRoleCounts: emptyRoleCounts(),
    strategies: { 0: "hard", 1: "hard", 2: "hard", 3: "hard" },
  };
}

function strategiesForPlay(humanSeat: Seat, tier: StrategyName): Record<Seat, StrategyName | null> {
  const result: Record<Seat, StrategyName | null> = { 0: tier, 1: tier, 2: tier, 3: tier };
  result[humanSeat] = null;

  return result;
}

export function currentRoleAndTribute(
  bundle: TributeBundle,
): { role: "king" | "queen"; tribute: TributeState } | null {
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
  role: "king" | "queen",
  next: TributeState,
): TributeBundle {
  return role === "king" ? { ...bundle, king: next } : { ...bundle, queen: next };
}

function loadInitial(mode: "play" | "watch"): RoyaltyState {
  if (mode === "watch") {
    return { session: newWatchSession(), lifetime: emptyLifetime() };
  }

  const stored = load();

  return {
    session: stored.currentSession ?? newPlaySession(),
    lifetime: stored.lifetime,
  };
}
