import { type } from "arktype";

import type { EventEnvelope } from "@projects/room-protocol/envelope";
import type { KnownEvent } from "@projects/room-protocol/kinds";
import { ROYALTY_MEMBER_CAP } from "@projects/room-protocol/limits";
import { gameStartedPayload } from "@projects/room-protocol/royalty";
import {
  ALL_SEATS,
  applyPlay,
  classifyHand,
  dealGame,
  finalTitles,
  gameIsOver,
} from "@projects/royalty/engine";
import type { GameState, Seat } from "@projects/royalty/engine";
import { allBotOccupancy } from "@projects/royalty/seat-occupancy";

import { botMove, humanMove } from "./royalty-moves";
import { emptyPlayLog, foldPlayLog } from "./royalty-play-log";
import { claim, release, seatAtNextDeal, start } from "./royalty-seating";
import { royaltySignals } from "./royalty-signals";
import { royaltyTable } from "./royalty-table";
import { eventBase } from "./royalty-types";
import type {
  RoyaltyEvent,
  RoyaltyGameStartedEvent,
  RoyaltyIntent,
  RoyaltyResult,
  RoyaltyState,
} from "./royalty-types";
import type { ReducerContext, RoomReducer } from "./types";

export type {
  RoyaltyBotTickIntent,
  RoyaltyEvent,
  RoyaltyIntent,
  RoyaltyState,
} from "./royalty-types";

export const royaltyReducer: RoomReducer<RoyaltyIntent, RoyaltyEvent, RoyaltyState> = {
  kind: "royalty",

  // A Member for every Seat and every queue spot (ROYALTY_QUEUE_CAP).
  memberCap: ROYALTY_MEMBER_CAP,

  initialState(): RoyaltyState {
    return {
      occupancy: allBotOccupancy(),
      queue: [],
      started: false,
      gameNumber: 0,
      game: null,
      rotation: null,
      playLog: emptyPlayLog(allBotOccupancy()),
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

  vacateIntent: (userId, intentId): RoyaltyIntent => ({
    kind: "royalty.vacate",
    payload: { userId },
    intentId,
  }),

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

function dispatch(state: RoyaltyState, intent: RoyaltyIntent, ctx: ReducerContext): RoyaltyResult {
  switch (intent.kind) {
    case "royalty.bot_tick": {
      const tick = intent.payload;

      return tick.action === "deal" ? deal(state, tick.seed, ctx) : botMove(state, tick, ctx);
    }

    case "royalty.play_hand":
      return humanMove(state, intent.payload, ctx);
    case "royalty.pass":
      return humanMove(state, "pass", ctx);
    case "royalty.claim_seat":
      return claim(state, ctx);
    case "royalty.release_seat":
      return release(state, ctx.fromUserId, ctx.fromUserId, ctx);
    case "royalty.vacate":
      return release(state, intent.payload.userId, null, ctx);
    case "royalty.start":
      return start(state, ctx);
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

function deal(state: RoyaltyState, seed: number, ctx: ReducerContext): RoyaltyResult {
  if (state.game !== null && !gameIsOver(state.game)) {
    return { ok: false, reason: "game_in_progress" };
  }

  const seated = seatAtNextDeal(state, ctx);
  const before = seated?.state ?? state;

  const opener = before.game === null ? "three-of-clubs-holder" : kingOf(before.game);
  const game = dealGame(seed, opener);
  const gameNumber = before.gameNumber + 1;

  const started: RoyaltyGameStartedEvent = {
    ...eventBase(ctx, null),
    kind: "royalty.game_started",
    payload: { gameNumber, opener: game.turn, seed },
  };

  const emit: Array<RoyaltyEvent> = seated === null ? [started] : [seated.event, started];

  return { ok: true, state: { ...before, started: true, gameNumber, game }, emit };
}

// Rebuilds state from the durable log. Moves go back through the engine, so a
// tampered or stale log can't put an illegal Hand on the table either.
function replay(state: RoyaltyState, event: KnownEvent): RoyaltyState {
  switch (event.kind) {
    case "royalty.started":
      return { ...state, started: true };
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

    case "royalty.game_started": {
      const { gameNumber, opener, seed } = event.payload;

      return seed === undefined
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

function kingOf(game: GameState): Seat {
  const titles = finalTitles(game);

  return ALL_SEATS.find((seat) => titles?.[seat] === "king") ?? game.turn;
}

// Another kind's intent routed here (the actor is kind-agnostic).
function unsupported(_intent: never): string {
  return "unsupported_intent";
}
