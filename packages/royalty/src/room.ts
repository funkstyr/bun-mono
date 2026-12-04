import {
  ROYALTY_GAME_ACTION_RATE_LIMIT_COUNT,
  ROYALTY_MEMBER_CAP,
  ROYALTY_QUEUE_CAP,
  ROYALTY_RATE_LIMIT_WINDOW_MS,
  ROYALTY_TRIBUTE_RATE_LIMIT_COUNT,
} from "@projects/room-protocol/limits";
import type { ActorIntent, RoomKindModule } from "@projects/room-protocol/room-kind";

import { royaltyBotDriver } from "./room-kind/bot-driver";
import { royaltyInstruments } from "./room-kind/metrics";
import { royaltyReducer } from "./room-kind/reducer";
import type { RoyaltyState } from "./room-kind/reducer";
import { isRoyaltySignal } from "./room-signals";
import { SEAT_NAME, SEATS } from "./seat/seat-utils";

// Royalty: four Seats, bots in any Seat no Player holds, and a queue.
export const royaltyRoomKind: RoomKindModule<RoyaltyState> = {
  kind: "royalty",
  reducer: royaltyReducer,
  driver: royaltyBotDriver,
  // A Member for every Seat and every queue spot (ROYALTY_QUEUE_CAP).
  memberCap: ROYALTY_MEMBER_CAP,

  vacate: (userId, intentId): ActorIntent => ({
    kind: "royalty.vacate",
    payload: { userId },
    intentId,
  }),

  // A bot Seat nobody in the queue is already waiting for, in an open Room.
  hasOpenSeat(state) {
    if (state.closed) {
      return false;
    }

    const botSeats = state.occupancy.filter((slot) => slot.kind === "bot").length;

    return botSeats > state.queue.length;
  },

  table: {
    fill(state) {
      const humanSeats = state.occupancy.filter((slot) => slot.kind === "human").length;

      return { humanSeats, queued: state.queue.length };
    },
    queueCap: ROYALTY_QUEUE_CAP,
  },

  // Each Player at the table, named by their Seat as the table names it.
  seatHolders(state) {
    return SEATS.flatMap((seat) => {
      const slot = state.occupancy[seat];

      return slot.kind === "human" ? [{ userId: slot.userId, seat, name: SEAT_NAME[seat] }] : [];
    });
  },

  // Per-Player budgets that only a runaway client meets. Bot ticks and
  // vacates are the Room's own intents, so they never count.
  intentPolicy: {
    rateLimits: [
      {
        intentKinds: [
          "royalty.claim_seat",
          "royalty.release_seat",
          "royalty.start",
          "royalty.play_hand",
          "royalty.pass",
          "royalty.close_room",
          "royalty.play_again",
        ],
        count: ROYALTY_GAME_ACTION_RATE_LIMIT_COUNT,
        windowMs: ROYALTY_RATE_LIMIT_WINDOW_MS,
        reason: "rate_limit_game_action",
      },
      {
        intentKinds: ["royalty.tribute_ask", "royalty.tribute_return"],
        count: ROYALTY_TRIBUTE_RATE_LIMIT_COUNT,
        windowMs: ROYALTY_RATE_LIMIT_WINDOW_MS,
        reason: "rate_limit_tribute",
      },
    ],
  },

  metrics(meter) {
    const instruments = royaltyInstruments(meter);

    return (signal, labels) => {
      if (isRoyaltySignal(signal)) {
        instruments.record(signal, labels);
      }
    };
  },
};
