import type { ReducerContext } from "@projects/room-protocol/room-kind";
import type { BotTickPayload, TributeAskPayload } from "@projects/room-protocol/royalty";

import { cardKey } from "../card/card-labels";
import {
  askCard,
  finalizeTribute,
  freshDealFor,
  returnCards,
  startKingTribute,
  startQueenTribute,
} from "../engine";
import type { Card, GameState, Seat, TributeState } from "../engine";
import { findHumanSeat } from "../seat-occupancy";
import {
  currentRoleAndTribute,
  effectiveAskerHand,
  effectiveTargetHand,
  withTributeUpdated,
} from "../tribute/tribute-bundle";
import type { TributeRole } from "../tribute/tribute-bundle";
import { eventBase } from "./types";
import type { RoomTribute, RoyaltyEvent, RoyaltyResult, RoyaltyState } from "./types";

// The tribute between two Games, run through the engine's own tribute steps
// (`askCard`, `returnCards`, `finalizeTribute`) exactly as solo runs them.
// The King asks the Joker, then the Queen asks the 3rd; each asker returns as
// many cards as they received. Then the King leads the next Game.

type Move = { kind: "ask"; card: Card } | { kind: "return"; cards: ReadonlyArray<Card> };

type BotTributeTick = Extract<BotTickPayload, { action: "ask" | "return" }>;

export function newTribute(game: GameState, seed: number): RoomTribute {
  const bundle = {
    king: startKingTribute(game),
    queen: startQueenTribute(game),
    fresh: freshDealFor(game, seed),
    freshSeed: seed,
  };

  return { bundle, attempts: [] };
}

// A Player's ask or return. Their Seat comes from who sent it.
export function humanTributeMove(
  state: RoyaltyState,
  move: Move,
  ctx: ReducerContext,
): RoyaltyResult {
  const seat = findHumanSeat(state.occupancy, ctx.fromUserId);

  if (seat === null) {
    return { ok: false, reason: "not_seated" };
  }

  return tributeMove(state, seat, move, ctx.fromUserId, ctx);
}

// A bot's ask or return, from the driver, checked like a Player's.
export function botTributeMove(
  state: RoyaltyState,
  tick: BotTributeTick,
  ctx: ReducerContext,
): RoyaltyResult {
  if (state.occupancy[tick.seat].kind !== "bot") {
    return { ok: false, reason: "not_a_bot_seat" };
  }

  const move: Move =
    tick.action === "ask"
      ? { kind: "ask", card: tick.card }
      : { kind: "return", cards: tick.cards };

  return tributeMove(state, tick.seat, move, null, ctx);
}

function tributeMove(
  state: RoyaltyState,
  seat: Seat,
  move: Move,
  from: string | null,
  ctx: ReducerContext,
): RoyaltyResult {
  const tribute = state.tribute;
  const game = state.game;

  if (tribute === null || game === null) {
    return { ok: false, reason: "no_tribute_in_progress" };
  }

  return move.kind === "ask"
    ? ask(state, game, tribute, seat, move.card, from, ctx)
    : giveBack(state, game, tribute, seat, move.cards, from, ctx);
}

function ask(
  state: RoyaltyState,
  game: GameState,
  tribute: RoomTribute,
  seat: Seat,
  card: TributeAskPayload["card"],
  from: string | null,
  ctx: ReducerContext,
): RoyaltyResult {
  const { bundle } = tribute;
  const active = currentRoleAndTribute(bundle);

  if (active === null) {
    return { ok: false, reason: "no_tribute_in_progress" };
  }

  const { role, tribute: current } = active;

  if (current.asker !== seat) {
    return { ok: false, reason: askedOut(tribute, seat) ? "no_asks_left" : "not_your_ask" };
  }

  if (current.phase !== "ask") {
    return { ok: false, reason: "no_asks_left" };
  }

  if (knownTo(bundle.fresh, current).has(cardKey(card))) {
    return { ok: false, reason: "card_known" };
  }

  const { state: next, hit } = askCard(current, card, effectiveTargetHand(bundle.fresh, current));
  const attempt = { role, seat, target: current.target, card: { ...card } };

  const emit: Array<RoyaltyEvent> = [
    { ...eventBase(ctx, from), kind: "royalty.tribute_asked", payload: attempt },
    {
      ...eventBase(ctx, from),
      kind: hit ? "royalty.tribute_hit" : "royalty.tribute_miss",
      payload: attempt,
    },
  ];

  const updated: RoomTribute = {
    bundle: withTributeUpdated(bundle, role, next),
    attempts: [...tribute.attempts, { role, card: { ...card }, hit }],
  };

  return settle(state, game, updated, emit, ctx);
}

function giveBack(
  state: RoyaltyState,
  game: GameState,
  tribute: RoomTribute,
  seat: Seat,
  cards: ReadonlyArray<Card>,
  from: string | null,
  ctx: ReducerContext,
): RoyaltyResult {
  const { bundle } = tribute;
  const active = currentRoleAndTribute(bundle);

  if (active === null) {
    return { ok: false, reason: "no_tribute_in_progress" };
  }

  const { role, tribute: current } = active;

  if (current.asker !== seat) {
    return { ok: false, reason: "not_your_return" };
  }

  if (current.phase !== "return") {
    return { ok: false, reason: "ask_not_done" };
  }

  if (cards.length !== current.returnsRemaining) {
    return { ok: false, reason: "wrong_return_count" };
  }

  if (!holdsAll(effectiveAskerHand(bundle.fresh, current), cards)) {
    return { ok: false, reason: "cards_not_held" };
  }

  const returned = cards.map((card) => ({ ...card }));

  const emit: Array<RoyaltyEvent> = [
    {
      ...eventBase(ctx, from),
      kind: "royalty.tribute_returned",
      payload: { role, seat, target: current.target, count: returned.length, cards: returned },
    },
  ];

  const updated = {
    ...tribute,
    bundle: withTributeUpdated(bundle, role, returnCards(current, returned)),
  };

  return settle(state, game, updated, emit, ctx);
}

// After a step: the tribute goes on, or, with both done, the next Game is
// dealt with the cards as exchanged and the King leads it.
function settle(
  state: RoyaltyState,
  game: GameState,
  tribute: RoomTribute,
  emit: Array<RoyaltyEvent>,
  ctx: ReducerContext,
): RoyaltyResult {
  if (currentRoleAndTribute(tribute.bundle) !== null) {
    return { ok: true, state: { ...state, tribute }, emit };
  }

  const next = finishTribute(state, game, tribute);

  emit.push({
    ...eventBase(ctx, null),
    kind: "royalty.game_started",
    payload: {
      gameNumber: next.gameNumber,
      opener: next.game.turn,
      seed: tribute.bundle.freshSeed,
      afterTribute: true,
    },
  });

  return { ok: true, state: next, emit };
}

export function finishTribute(
  state: RoyaltyState,
  game: GameState,
  { bundle }: RoomTribute,
): RoyaltyState & { game: GameState } {
  const next = finalizeTribute(game, bundle.king, bundle.queen, bundle.freshSeed);

  return { ...state, game: next, gameNumber: state.gameNumber + 1, tribute: null };
}

// Rebuilds a logged ask or return: the engine decides the hit again, so a
// stale log can't hand over a card the target never held.
export function replayTributeMove(
  state: RoyaltyState,
  role: TributeRole,
  seat: Seat,
  move: Move,
): RoyaltyState {
  const tribute = state.tribute;
  const active = tribute === null ? null : currentRoleAndTribute(tribute.bundle);

  if (
    tribute === null ||
    active === null ||
    active.role !== role ||
    active.tribute.asker !== seat
  ) {
    return state;
  }

  const { bundle } = tribute;
  const current = active.tribute;

  if (move.kind === "return") {
    return {
      ...state,
      tribute: {
        ...tribute,
        bundle: withTributeUpdated(bundle, role, returnCards(current, move.cards)),
      },
    };
  }

  const { state: next, hit } = askCard(
    current,
    move.card,
    effectiveTargetHand(bundle.fresh, current),
  );

  return {
    ...state,
    tribute: {
      bundle: withTributeUpdated(bundle, role, next),
      attempts: [...tribute.attempts, { role, card: move.card, hit }],
    },
  };
}

// Cards the asker can't usefully ask for: their own, and every card already
// asked for (a hit is theirs now, a miss is publicly not the target's).
function knownTo(fresh: GameState, t: TributeState): ReadonlySet<string> {
  return new Set([...effectiveAskerHand(fresh, t), ...t.missed, ...t.received].map(cardKey));
}

// Whether `seat` was an asker whose ask is already over.
function askedOut({ bundle }: RoomTribute, seat: Seat): boolean {
  return [bundle.king, bundle.queen].some((t) => t.asker === seat && t.phase === "return");
}

// Every card in `cards` is in `hand`, each once.
function holdsAll(hand: ReadonlyArray<Card>, cards: ReadonlyArray<Card>): boolean {
  const held = new Set(hand.map(cardKey));
  const keys = cards.map(cardKey);

  return new Set(keys).size === keys.length && keys.every((key) => held.has(key));
}
