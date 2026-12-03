import { gameIsOver } from "@projects/royalty/engine";
import { claimSeat, releaseSeat, seatQueued } from "@projects/royalty/seat-occupancy";
import type { Seating, SeatingResult } from "@projects/royalty/seat-occupancy";

import { eventBase } from "./royalty-types";
import type { RoyaltyResult, RoyaltySeatChangedEvent, RoyaltyState } from "./royalty-types";
import type { ReducerContext } from "./types";

// Seat claims, releases and the lobby. Occupancy changes go out as a durable
// `seat_changed` carrying the whole seating, so replay just adopts it.

export function claim(state: RoyaltyState, ctx: ReducerContext): RoyaltyResult {
  const inProgress = state.game !== null && !gameIsOver(state.game);

  const result = claimSeat(seatingOf(state), ctx.fromUserId, inProgress);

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

// Queued Players take their Seats as a Game is dealt. Null when nobody was
// waiting for a free Seat.
export function seatQueuedAtDeal(
  state: RoyaltyState,
  ctx: ReducerContext,
): { state: RoyaltyState; event: RoyaltySeatChangedEvent } | null {
  const before = seatingOf(state);
  const after = seatQueued(before);

  if (after.queue.length === before.queue.length) {
    return null;
  }

  return { state: { ...state, ...after }, event: seatChanged(after, null, ctx) };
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
): RoyaltySeatChangedEvent {
  return {
    ...eventBase(ctx, from),
    kind: "royalty.seat_changed",
    payload: { occupancy: [...seating.occupancy], queue: [...seating.queue] },
  };
}

function seatingOf(state: RoyaltyState): Seating {
  return { occupancy: state.occupancy, queue: state.queue };
}
