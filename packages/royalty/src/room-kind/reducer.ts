import { type } from "arktype";

import type { EventEnvelope } from "@projects/room-protocol/envelope";
import type { KnownEvent } from "@projects/room-protocol/kinds";
import type { ReducerContext, RoomReducer } from "@projects/room-protocol/room-kind";
import {
  gameStartedPayload,
  tributeReturnedPayload,
  tributeStartedPayload,
} from "@projects/room-protocol/royalty";

import { applyPlay, classifyHand, dealGame, gameIsOver } from "../engine";
import type { Seat } from "../engine";
import { royaltySignals } from "../room-signals";
import { allBotOccupancy } from "../seat-occupancy";
import { botMove, humanMove } from "./moves";
import { emptyPlayLog, foldPlayLog } from "./play-log";
import { claim, release, seatAtNextDeal, start } from "./seating";
import { EMPTY_TALLY, tallyGame } from "./session-tally";
import { royaltyTable } from "./table";
import {
  botTributeMove,
  finishTribute,
  humanTributeMove,
  newTribute,
  replayTributeMove,
} from "./tribute";
import { eventBase } from "./types";
import type {
  RoyaltyEvent,
  RoyaltyGameStartedEvent,
  RoyaltyIntent,
  RoyaltyResult,
  RoyaltyState,
  RoyaltyTributeStartedEvent,
} from "./types";

export type { RoyaltyEvent, RoyaltyIntent, RoyaltyState } from "./types";

export const royaltyReducer: RoomReducer<RoyaltyIntent, RoyaltyEvent, RoyaltyState> = {
  kind: "royalty",

  initialState(room): RoyaltyState {
    return {
      occupancy: allBotOccupancy(),
      queue: [],
      started: false,
      gameNumber: 0,
      game: null,
      rotation: null,
      tribute: null,
      playLog: emptyPlayLog(allBotOccupancy()),
      host: room.createdBy,
      closed: false,
      nextRoom: null,
      session: EMPTY_TALLY,
    };
  },

  rehydrate(state, durableEvents): RoyaltyState {
    let next = state;

    for (const event of durableEvents) {
      next = logged(next, replay(next, event), [event]);
    }

    return next;
  },

  handle(state, intent, ctx): RoyaltyResult {
    const result = dispatch(state, intent, ctx);

    if (!result.ok) {
      return result;
    }

    const next = logged(state, result.state, result.emit);

    return { ...result, state: next, signals: royaltySignals(state, next) };
  },

  view(state, viewerUserId) {
    return { kind: "royalty.state_snapshot", payload: royaltyTable(state, viewerUserId) };
  },

  // Server-only fields never leave: deal seeds, and which cards a tribute
  // returned (only the two Seats involved see those, in their hands).
  redact(event): EventEnvelope {
    switch (event.kind) {
      case "royalty.game_started":
        return withoutSeed(event, gameStartedPayload(event.payload));
      case "royalty.tribute_started":
        return withoutSeed(event, tributeStartedPayload(event.payload));
      case "royalty.tribute_returned": {
        const returned = tributeReturnedPayload(event.payload);

        if (returned instanceof type.errors) {
          return event;
        }

        const { cards: _cards, ...wire } = returned;

        return { ...event, payload: wire };
      }

      default:
        return event;
    }
  },
};

function withoutSeed(
  event: EventEnvelope,
  payload: { seed?: number } | InstanceType<typeof type.errors>,
): EventEnvelope {
  if (payload instanceof type.errors) {
    return event;
  }

  const { seed: _seed, ...wire } = payload;

  return { ...event, payload: wire };
}

function dispatch(state: RoyaltyState, intent: RoyaltyIntent, ctx: ReducerContext): RoyaltyResult {
  // Play again is the one thing a closed Room still takes.
  if (intent.kind === "royalty.play_again") {
    return playAgain(state, intent.payload.nextSlug, ctx);
  }

  // A closed Room plays nothing more, and nobody sits down in it.
  if (state.closed) {
    return { ok: false, reason: "room_closed" };
  }

  switch (intent.kind) {
    case "royalty.bot_tick": {
      const tick = intent.payload;

      if (tick.action === "deal") {
        return deal(state, tick.seed, ctx);
      }

      return tick.action === "ask" || tick.action === "return"
        ? botTributeMove(state, tick, ctx)
        : botMove(state, tick, ctx);
    }

    case "royalty.play_hand":
      return humanMove(state, intent.payload, ctx);
    case "royalty.pass":
      return humanMove(state, "pass", ctx);
    case "royalty.tribute_ask":
      return humanTributeMove(state, { kind: "ask", card: intent.payload.card }, ctx);
    case "royalty.tribute_return":
      return humanTributeMove(state, { kind: "return", cards: intent.payload.cards }, ctx);
    case "royalty.claim_seat":
      return claim(state, ctx);
    case "royalty.release_seat":
      return release(state, ctx.fromUserId, ctx.fromUserId, ctx);
    case "royalty.vacate":
      return release(state, intent.payload.userId, null, ctx);
    case "royalty.start":
      return start(state, ctx);
    case "royalty.close_room":
      return closeRoom(state, ctx);
    default:
      return { ok: false, reason: unsupported(intent) };
  }
}

// Folds a step's events into the play log, against the Game as it was before.
function logged(
  before: RoyaltyState,
  after: RoyaltyState,
  events: ReadonlyArray<KnownEvent>,
): RoyaltyState {
  let playLog = before.playLog;

  for (const event of events) {
    playLog = foldPlayLog(playLog, event, before.game);
  }

  return { ...after, playLog };
}

// Deals the next Game. After a finished Game this opens its tribute instead,
// on this seed; the Game starts once the tribute is done. Seats change here,
// so a Player rotated in pays the Joker's tribute from their fresh hand.
function deal(state: RoyaltyState, seed: number, ctx: ReducerContext): RoyaltyResult {
  if (state.tribute !== null) {
    return { ok: false, reason: "tribute_in_progress" };
  }

  if (state.game !== null && !gameIsOver(state.game)) {
    return { ok: false, reason: "game_in_progress" };
  }

  const seated = seatAtNextDeal(state, ctx);
  const before = seated?.state ?? state;
  const emit: Array<RoyaltyEvent> = seated === null ? [] : [seated.event];

  if (before.game !== null) {
    const started: RoyaltyTributeStartedEvent = {
      ...eventBase(ctx, null),
      kind: "royalty.tribute_started",
      payload: { gameNumber: before.gameNumber + 1, seed },
    };

    return {
      ok: true,
      state: { ...before, tribute: newTribute(before.game, seed) },
      emit: [...emit, started],
    };
  }

  const game = dealGame(seed, "three-of-clubs-holder");
  const gameNumber = before.gameNumber + 1;

  const started: RoyaltyGameStartedEvent = {
    ...eventBase(ctx, null),
    kind: "royalty.game_started",
    payload: { gameNumber, opener: game.turn, seed },
  };

  return {
    ok: true,
    state: { ...before, started: true, gameNumber, game },
    emit: [...emit, started],
  };
}

// The host ends the Room for everyone. The hosts close every connection once
// `room.closed` is out; each viewer's Table then carries their summary.
function closeRoom(state: RoyaltyState, ctx: ReducerContext): RoyaltyResult {
  if (ctx.fromUserId !== state.host) {
    return { ok: false, reason: "not_host" };
  }

  return {
    ok: true,
    state: { ...state, closed: true },
    emit: [{ ...eventBase(ctx, ctx.fromUserId), kind: "room.closed", payload: {} }],
  };
}

// After closing the Room, the host points everyone at the next one, once.
// The hosts have already checked the host created that Royalty Room.
function playAgain(state: RoyaltyState, nextSlug: string, ctx: ReducerContext): RoyaltyResult {
  if (ctx.fromUserId !== state.host) {
    return { ok: false, reason: "not_host" };
  }

  if (!state.closed) {
    return { ok: false, reason: "room_not_closed" };
  }

  if (state.nextRoom !== null) {
    return { ok: false, reason: "next_room_set" };
  }

  return {
    ok: true,
    state: { ...state, nextRoom: nextSlug },
    emit: [{ ...eventBase(ctx, ctx.fromUserId), kind: "room.next", payload: { slug: nextSlug } }],
  };
}

// Rebuilds state from the durable log. Moves go back through the engine, so a
// tampered or stale log can't put an illegal Hand on the table either.
function replay(state: RoyaltyState, event: KnownEvent): RoyaltyState {
  switch (event.kind) {
    case "room.closed":
      return { ...state, closed: true };
    case "room.next":
      return { ...state, nextRoom: event.payload.slug };
    case "royalty.started":
      return { ...state, started: true };
    case "royalty.game_ended": {
      // The tally rides on each game_ended whole, so it outlives the early
      // Games the log prunes. An older host's has none: count this Game.
      const { session, titles } = event.payload;

      return { ...state, session: session ?? tallyGame(state.session, state.occupancy, titles) };
    }

    case "royalty.seat_changed": {
      const [a, b, c, d] = event.payload.occupancy;

      if (a === undefined || b === undefined || c === undefined || d === undefined) {
        return state;
      }

      // A Rotation is only ever made at a deal, for the Game about to start.
      const { rotation } = event.payload;

      return {
        ...state,
        occupancy: [a, b, c, d],
        queue: event.payload.queue,
        rotation:
          rotation === undefined
            ? state.rotation
            : { ...rotation, gameNumber: state.gameNumber + 1 },
      };
    }

    case "royalty.tribute_started": {
      const { seed } = event.payload;
      const game = state.game;

      return seed === undefined || game === null || !gameIsOver(game)
        ? state
        : { ...state, tribute: newTribute(game, seed) };
    }

    case "royalty.tribute_asked": {
      const { role, seat, card } = event.payload;

      return replayTributeMove(state, role, seat, { kind: "ask", card });
    }

    case "royalty.tribute_returned": {
      const { role, seat, cards } = event.payload;

      return cards === undefined
        ? state
        : replayTributeMove(state, role, seat, { kind: "return", cards });
    }

    case "royalty.game_started": {
      const { gameNumber, opener, seed, afterTribute } = event.payload;

      // The Game a tribute led into: deal it with the cards as exchanged.
      if (state.tribute !== null && state.game !== null) {
        return { ...finishTribute(state, state.game, state.tribute), started: true, gameNumber };
      }

      // Its tribute was pruned from the log: dealing it plain would be wrong.
      return seed === undefined || afterTribute === true
        ? state
        : { ...state, started: true, gameNumber, game: dealGame(seed, opener) };
    }

    case "royalty.hand_played": {
      const hand = classifyHand(event.payload.hand.cards);

      return hand === null ? state : replayMove(state, event.payload.seat, { kind: "play", hand });
    }

    case "royalty.passed":
      return replayMove(state, event.payload.seat, { kind: "pass" });
    default:
      return state;
  }
}

function replayMove(
  state: RoyaltyState,
  seat: Seat,
  action: Parameters<typeof applyPlay>[2],
): RoyaltyState {
  return state.game === null ? state : { ...state, game: applyPlay(state.game, seat, action) };
}

// Another kind's intent routed here (the actor is kind-agnostic).
function unsupported(_intent: never): string {
  return "unsupported_intent";
}
