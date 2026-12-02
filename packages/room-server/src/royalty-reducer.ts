import { type } from "arktype";

import type { EventEnvelope, IntentEnvelope } from "@projects/room-protocol/envelope";
import type { KnownEvent } from "@projects/room-protocol/kinds";
import { gameStartedPayload } from "@projects/room-protocol/royalty";
import type {
  BotTickPayload,
  GameEndedPayload,
  GameStartedPayload,
  HandPlayedPayload,
  PassedPayload,
} from "@projects/room-protocol/royalty";
import {
  ALL_SEATS,
  applyPlay,
  classifyHand,
  dealGame,
  finalTitles,
  gameIsOver,
} from "@projects/royalty/engine";
import type { Action, Card, GameState, Seat } from "@projects/royalty/engine";
import { allBotOccupancy } from "@projects/royalty/seat-occupancy";
import type { Occupancy } from "@projects/royalty/seat-occupancy";

import { royaltyTable } from "./royalty-table";
import type { ReducerContext, ReducerResult, RoomReducer } from "./types";

export type RoyaltyBotTickIntent = IntentEnvelope & {
  kind: "royalty.bot_tick";
  payload: BotTickPayload;
};

export type RoyaltyIntent = RoyaltyBotTickIntent;

export type RoyaltyGameStartedEvent = EventEnvelope & {
  kind: "royalty.game_started";
  payload: GameStartedPayload;
};

export type RoyaltyHandPlayedEvent = EventEnvelope & {
  kind: "royalty.hand_played";
  payload: HandPlayedPayload;
};

export type RoyaltyPassedEvent = EventEnvelope & {
  kind: "royalty.passed";
  payload: PassedPayload;
};

export type RoyaltyGameEndedEvent = EventEnvelope & {
  kind: "royalty.game_ended";
  payload: GameEndedPayload;
};

export type RoyaltyEvent =
  | RoyaltyGameStartedEvent
  | RoyaltyHandPlayedEvent
  | RoyaltyPassedEvent
  | RoyaltyGameEndedEvent;

// `game` is the current Game, or the last one once it is decided (it stays
// until the next deal so the King can lead it). `gameNumber` counts deals.
export type RoyaltyState = {
  occupancy: Occupancy;
  gameNumber: number;
  game: GameState | null;
};

type Result = ReducerResult<RoyaltyState, RoyaltyEvent>;

export const royaltyReducer: RoomReducer<RoyaltyIntent, RoyaltyEvent, RoyaltyState> = {
  kind: "royalty",

  initialState(): RoyaltyState {
    return { occupancy: allBotOccupancy(), gameNumber: 0, game: null };
  },

  rehydrate(state, durableEvents): RoyaltyState {
    let next = state;

    for (const event of durableEvents) {
      next = replay(next, event);
    }

    return next;
  },

  handle(state, intent, ctx): Result {
    const tick = intent.payload;

    if (tick.action === "deal") {
      return deal(state, tick.seed, ctx);
    }

    return botMove(state, tick, ctx);
  },

  view(state, viewerUserId) {
    return { kind: "royalty.state_snapshot", payload: royaltyTable(state, viewerUserId) };
  },

  redact(event): EventEnvelope {
    if (event.kind !== "royalty.game_started") {
      return event;
    }

    const started = gameStartedPayload(event.payload);

    if (started instanceof type.errors) {
      return event;
    }

    const { seed: _seed, ...wire } = started;

    return { ...event, payload: wire };
  },
};

function deal(state: RoyaltyState, seed: number, ctx: ReducerContext): Result {
  if (state.game !== null && !gameIsOver(state.game)) {
    return { ok: false, reason: "game_in_progress" };
  }

  const opener = state.game === null ? "three-of-clubs-holder" : kingOf(state.game);
  const game = dealGame(seed, opener);
  const gameNumber = state.gameNumber + 1;

  const started: RoyaltyGameStartedEvent = {
    ...eventBase(ctx),
    kind: "royalty.game_started",
    payload: { gameNumber, opener: game.turn, seed },
  };

  return { ok: true, state: { ...state, gameNumber, game }, emit: [started] };
}

function botMove(
  state: RoyaltyState,
  tick: Exclude<BotTickPayload, { action: "deal" }>,
  ctx: ReducerContext,
): Result {
  const game = state.game;

  if (game === null || gameIsOver(game)) {
    return { ok: false, reason: "no_game_in_progress" };
  }

  if (state.occupancy[tick.seat].kind !== "bot") {
    return { ok: false, reason: "not_a_bot_seat" };
  }

  if (tick.seat !== game.turn) {
    return { ok: false, reason: "not_your_turn" };
  }

  const action = toAction(tick);

  if (action === null) {
    return { ok: false, reason: "illegal_hand" };
  }

  const next = applyPlay(game, tick.seat, action);

  if (next === game) {
    return { ok: false, reason: "illegal_move" };
  }

  const emit: Array<RoyaltyEvent> = [moveEvent(tick.seat, action, ctx)];
  const titles = finalTitles(next);

  if (titles !== null) {
    emit.push({
      ...eventBase(ctx),
      kind: "royalty.game_ended",
      payload: { gameNumber: state.gameNumber, titles },
    });
  }

  return { ok: true, state: { ...state, game: next }, emit };
}

function toAction(tick: Exclude<BotTickPayload, { action: "deal" }>): Action | null {
  if (tick.action === "pass") {
    return { kind: "pass" };
  }

  const hand = classifyHand(tick.cards);

  return hand === null ? null : { kind: "play", hand };
}

function moveEvent(seat: Seat, action: Action, ctx: ReducerContext): RoyaltyEvent {
  if (action.kind === "pass") {
    return { ...eventBase(ctx), kind: "royalty.passed", payload: { seat } };
  }

  return {
    ...eventBase(ctx),
    kind: "royalty.hand_played",
    payload: { seat, hand: { type: action.hand.type, cards: copyCards(action.hand.cards) } },
  };
}

// Bot moves come from the server, not a Member, so their events carry no
// `from`. The actor assigns `position`.
function eventBase(ctx: ReducerContext): Omit<EventEnvelope, "kind" | "payload"> {
  return { id: ctx.nextEventId(), ts: ctx.now(), position: 0, from: null, durable: true };
}

function replay(state: RoyaltyState, event: KnownEvent): RoyaltyState {
  if (event.kind === "royalty.game_started") {
    const { gameNumber, opener, seed } = event.payload;

    return seed === undefined ? state : { ...state, gameNumber, game: dealGame(seed, opener) };
  }

  if (state.game === null) {
    return state;
  }

  if (event.kind === "royalty.hand_played") {
    const { seat, hand } = event.payload;

    return { ...state, game: applyPlay(state.game, seat, { kind: "play", hand }) };
  }

  if (event.kind === "royalty.passed") {
    const { seat } = event.payload;

    return { ...state, game: applyPlay(state.game, seat, { kind: "pass" }) };
  }

  return state;
}

function kingOf(game: GameState): Seat {
  const titles = finalTitles(game);

  return ALL_SEATS.find((seat) => titles?.[seat] === "king") ?? game.turn;
}

function copyCards(cards: ReadonlyArray<Card>): Array<Card> {
  return cards.map((card) => ({ ...card }));
}
