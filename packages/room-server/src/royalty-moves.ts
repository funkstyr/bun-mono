import type { ReducerContext } from "@projects/room-protocol/room-kind";
import type { BotTickPayload, PlayHandPayload } from "@projects/room-protocol/royalty";
import { applyPlay, classifyHand, finalTitles, gameIsOver } from "@projects/royalty/engine";
import type { Action, Card, Seat } from "@projects/royalty/engine";
import { findHumanSeat } from "@projects/royalty/seat-occupancy";

import { eventBase } from "./royalty-types";
import type { RoyaltyEvent, RoyaltyResult, RoyaltyState } from "./royalty-types";

type BotMove = Exclude<BotTickPayload, { action: "deal" }>;

// A bot's move, from the driver. Validated exactly like a Player's, so a bot
// can never make a move a human couldn't.
export function botMove(state: RoyaltyState, tick: BotMove, ctx: ReducerContext): RoyaltyResult {
  if (state.occupancy[tick.seat].kind !== "bot") {
    return { ok: false, reason: "not_a_bot_seat" };
  }

  const action = tick.action === "pass" ? passAction() : playAction(tick.cards);

  return applyMove(state, tick.seat, action, null, ctx);
}

// A Player's move. Their Seat comes from who sent it, never from the wire.
export function humanMove(
  state: RoyaltyState,
  move: PlayHandPayload | "pass",
  ctx: ReducerContext,
): RoyaltyResult {
  const seat = findHumanSeat(state.occupancy, ctx.fromUserId);

  if (seat === null) {
    return { ok: false, reason: "not_seated" };
  }

  const action = move === "pass" ? passAction() : playAction(move.cards);

  return applyMove(state, seat, action, ctx.fromUserId, ctx);
}

function passAction(): Action {
  return { kind: "pass" };
}

// Null when the cards don't make a Hand of any type.
function playAction(cards: ReadonlyArray<Card>): Action | null {
  const hand = classifyHand(cards);

  return hand === null ? null : { kind: "play", hand };
}

function applyMove(
  state: RoyaltyState,
  seat: Seat,
  action: Action | null,
  from: string | null,
  ctx: ReducerContext,
): RoyaltyResult {
  const game = state.game;

  if (game === null || gameIsOver(game)) {
    return { ok: false, reason: "no_game_in_progress" };
  }

  if (seat !== game.turn) {
    return { ok: false, reason: "not_your_turn" };
  }

  if (action === null) {
    return { ok: false, reason: "illegal_hand" };
  }

  // The engine refuses (returns the same state) anything the rules don't
  // allow: cards not held, a Hand that doesn't beat the top, passing a lead.
  const next = applyPlay(game, seat, action);

  if (next === game) {
    return { ok: false, reason: rejectionFor(state, action) };
  }

  const emit: Array<RoyaltyEvent> = [moveEvent(seat, action, from, ctx)];
  const titles = finalTitles(next);

  if (titles !== null) {
    emit.push({
      ...eventBase(ctx, null),
      kind: "royalty.game_ended",
      payload: { gameNumber: state.gameNumber, titles },
    });
  }

  return { ok: true, state: { ...state, game: next }, emit };
}

// Why the engine refused, in words a Player's toast can use.
function rejectionFor(state: RoyaltyState, action: Action): string {
  if (action.kind === "pass") {
    return state.game?.trick.top === null ? "cannot_pass_lead" : "illegal_move";
  }

  return "illegal_move";
}

function moveEvent(
  seat: Seat,
  action: Action,
  from: string | null,
  ctx: ReducerContext,
): RoyaltyEvent {
  if (action.kind === "pass") {
    return { ...eventBase(ctx, from), kind: "royalty.passed", payload: { seat } };
  }

  return {
    ...eventBase(ctx, from),
    kind: "royalty.hand_played",
    payload: { seat, hand: { type: action.hand.type, cards: copyCards(action.hand.cards) } },
  };
}

function copyCards(cards: ReadonlyArray<Card>): Array<Card> {
  return cards.map((card) => ({ ...card }));
}
