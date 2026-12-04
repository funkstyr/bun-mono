import type { ReducerContext } from "@projects/room-protocol/room-kind";

import { ALL_SEATS, finalTitles, gameIsOver } from "../engine";
import type { GameState, Seat } from "../engine";
import { claimSeat, releaseSeat, seatAtDeal } from "../seat-occupancy";
import type { Rotation, Seating, SeatingResult } from "../seat-occupancy";
import { eventBase } from "./types";
import type { RoyaltyResult, RoyaltySeatChangedEvent, RoyaltyState } from "./types";

// Seat claims, releases and the lobby. Occupancy changes go out as a durable
// `seat_changed` carrying the whole seating, so replay just adopts it.

export function claim(state: RoyaltyState, ctx: ReducerContext): RoyaltyResult {
  // A tribute is part of the next Game's deal: claims made during it queue.
  const inProgress = state.tribute !== null || (state.game !== null && !gameIsOver(state.game));

  const result = claimSeat(seatingOf(state), ctx.fromUserId, {
    gameInProgress: inProgress,
    nextGame: state.gameNumber + 1,
  });

  return seatingStep(state, result, ctx.fromUserId, ctx);
}

// Releases the sender's Seat, or (`vacate`, from the Room itself, so `from`
// is null) the named Player's.
export function release(
  state: RoyaltyState,
  userId: string,
  from: string | null,
  ctx: ReducerContext,
): RoyaltyResult {
  return seatingStep(state, releaseSeat(seatingOf(state), userId), from, ctx);
}

// Closes the lobby; the driver deals the first Game once `started` is set.
export function start(state: RoyaltyState, ctx: ReducerContext): RoyaltyResult {
  if (state.started) {
    return { ok: false, reason: "already_started" };
  }

  return {
    ok: true,
    state: { ...state, started: true },
    emit: [{ ...eventBase(ctx, ctx.fromUserId), kind: "royalty.started", payload: {} }],
  };
}

// Who sits where as a Game is dealt: queued Players take bot Seats, or the
// last Game's Joker rotates out for the front of the queue. Null when the
// seating didn't change.
export function seatAtNextDeal(
  state: RoyaltyState,
  ctx: ReducerContext,
): { state: RoyaltyState; event: RoyaltySeatChangedEvent } | null {
  const before = seatingOf(state);

  const { seating, rotation } = seatAtDeal(before, {
    gameNumber: state.gameNumber,
    joker: state.game === null ? null : jokerOf(state.game),
  });

  if (seating === before) {
    return null;
  }

  const next: RoyaltyState = {
    ...state,
    ...seating,
    rotation:
      rotation === null ? state.rotation : { ...rotation, gameNumber: state.gameNumber + 1 },
  };

  return { state: next, event: seatChanged(seating, null, ctx, rotation) };
}

function jokerOf(game: GameState): Seat | null {
  const titles = finalTitles(game);

  return ALL_SEATS.find((seat) => titles?.[seat] === "joker") ?? null;
}

function seatingStep(
  state: RoyaltyState,
  result: SeatingResult,
  from: string | null,
  ctx: ReducerContext,
): RoyaltyResult {
  if (!result.ok) {
    return { ok: false, reason: result.reason };
  }

  return {
    ok: true,
    state: { ...state, ...result.seating },
    emit: [seatChanged(result.seating, from, ctx)],
  };
}

function seatChanged(
  seating: Seating,
  from: string | null,
  ctx: ReducerContext,
  rotation: Rotation | null = null,
): RoyaltySeatChangedEvent {
  const payload = { occupancy: [...seating.occupancy], queue: [...seating.queue] };

  return {
    ...eventBase(ctx, from),
    kind: "royalty.seat_changed",
    payload: rotation === null ? payload : { ...payload, rotation },
  };
}

function seatingOf(state: RoyaltyState): Seating {
  return { occupancy: state.occupancy, queue: state.queue };
}
