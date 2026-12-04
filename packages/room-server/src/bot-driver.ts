import type { DriverContext, DriverTick, RoomDriver } from "@projects/room-protocol/room-kind";
import { decide } from "@projects/royalty/bot";
import { BETWEEN_GAMES_MS, BOT_PASS_MS, BOT_PLAY_MS, gameIsOver } from "@projects/royalty/engine";

import type { RoyaltyBotTickIntent, RoyaltyIntent, RoyaltyState } from "./royalty-types";

// Deal seeds span the engine shuffle's 31-bit range.
const SEED_RANGE = 2 ** 31;

// Plays a Royalty Room's bot seats at solo Watch pace, and skips human Seats
// (their Players move for themselves). Each tick is a
// synthetic `royalty.bot_tick` the reducer validates like any other intent,
// so a bot can never make a move a human couldn't.
export const royaltyBotDriver: RoomDriver<RoyaltyState, RoyaltyIntent> = {
  next(state, ctx) {
    const game = state.game;

    // A Room waits in its lobby until someone starts it.
    if (game === null) {
      return state.started ? tick(0, { action: "deal", seed: seedFrom(ctx) }, ctx) : null;
    }

    if (gameIsOver(game)) {
      return tick(BETWEEN_GAMES_MS, { action: "deal", seed: seedFrom(ctx) }, ctx);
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
