import type { DriverContext, DriverTick, RoomDriver } from "@projects/room-protocol/room-kind";

import { decide } from "../bot";
import {
  ROOM_BETWEEN_GAMES_MS,
  BOT_ASK_MS,
  BOT_PASS_MS,
  BOT_PLAY_MS,
  BOT_RETURN_MS,
  gameIsOver,
} from "../engine";
import { currentRoleAndTribute, effectiveAskerHand } from "../tribute/tribute-bundle";
import type { RoomTribute, RoyaltyBotTickIntent, RoyaltyIntent, RoyaltyState } from "./types";

// Deal seeds span the engine shuffle's 31-bit range.
const SEED_RANGE = 2 ** 31;

// Plays a Royalty Room's bot seats at solo Watch pace, and skips human Seats
// (their Players move for themselves). Between Games it waits longer than Watch
// (ROOM_BETWEEN_GAMES_MS), so Players can read the results sheet. Each tick is a
// synthetic `royalty.bot_tick` the reducer validates like any other intent,
// so a bot can never make a move a human couldn't.
export const royaltyBotDriver: RoomDriver<RoyaltyState, RoyaltyIntent> = {
  next(state, ctx) {
    const game = state.game;

    // A closed Room is over: nothing more is dealt or played.
    if (state.closed) {
      return null;
    }

    // A Room waits in its lobby until someone starts it.
    if (game === null) {
      return state.started ? tick(0, { action: "deal", seed: seedFrom(ctx) }, ctx) : null;
    }

    if (state.tribute !== null) {
      return tributeTick(state, state.tribute, ctx);
    }

    // The next Game is dealt only while a Player holds a Seat or is queued
    // for one: a table of
    // bots plays the Game it was started for, then waits for someone to sit,
    // rather than playing on for watchers alone.
    if (gameIsOver(game)) {
      if (!hasPlayer(state)) {
        return null;
      }

      return tick(ROOM_BETWEEN_GAMES_MS, { action: "deal", seed: seedFrom(ctx) }, ctx);
    }

    const seat = game.turn;
    const slot = state.occupancy[seat];

    if (slot.kind !== "bot") {
      return null;
    }

    const move = decide({ phase: "play", strategy: slot.strategy, state: game, seat });

    if (move.kind === "play") {
      return tick(BOT_PLAY_MS, { action: "play", seat, cards: [...move.hand.cards] }, ctx);
    }

    if (move.kind === "pass") {
      return tick(BOT_PASS_MS, { action: "pass", seat }, ctx);
    }

    return null;
  },
};

// Whether a Player holds a Seat, or waits in the queue for the next deal.
function hasPlayer(state: RoyaltyState): boolean {
  return state.queue.length > 0 || state.occupancy.some((slot) => slot.kind === "human");
}

// A bot asker's next ask or return, chosen and paced as solo's
// `nextTributeStep` does; null while a Player's ask or return is awaited.
function tributeTick(
  state: RoyaltyState,
  { bundle }: RoomTribute,
  ctx: DriverContext,
): DriverTick<RoyaltyIntent> | null {
  const active = currentRoleAndTribute(bundle);

  if (active === null) {
    return null;
  }

  const current = active.tribute;
  const seat = current.asker;
  const slot = state.occupancy[seat];

  if (slot.kind !== "bot") {
    return null;
  }

  const hand = effectiveAskerHand(bundle.fresh, current);

  if (current.phase === "ask") {
    const move = decide({
      phase: "tribute-ask",
      strategy: slot.strategy,
      state: current,
      askerHand: hand,
    });

    return move.kind === "ask"
      ? tick(BOT_ASK_MS, { action: "ask", seat, card: move.card }, ctx)
      : null;
  }

  const move = decide({
    phase: "tribute-return",
    strategy: slot.strategy,
    state: current,
    giverHand: hand,
  });

  if (move.kind !== "return") {
    return null;
  }

  const delayMs = BOT_RETURN_MS * Math.max(move.cards.length, 1);

  return tick(delayMs, { action: "return", seat, cards: [...move.cards] }, ctx);
}

function tick(
  delayMs: number,
  payload: RoyaltyBotTickIntent["payload"],
  ctx: DriverContext,
): DriverTick<RoyaltyIntent> {
  return { delayMs, intent: { kind: "royalty.bot_tick", payload, intentId: ctx.nextIntentId() } };
}

function seedFrom(ctx: DriverContext): number {
  return Math.floor(ctx.random() * SEED_RANGE);
}
