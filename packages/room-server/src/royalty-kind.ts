import { ROYALTY_MEMBER_CAP, ROYALTY_QUEUE_CAP } from "@projects/room-protocol/limits";
import type { ActorIntent, RoomKindModule } from "@projects/room-protocol/room-kind";

import { royaltyBotDriver } from "./bot-driver";
import { royaltyInstruments } from "./royalty-metrics";
import { royaltyReducer } from "./royalty-reducer";
import type { RoyaltyState } from "./royalty-reducer";
import { isRoyaltySignal } from "./royalty-signals";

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

  // A bot Seat nobody in the queue is already waiting for.
  hasOpenSeat(state) {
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

  metrics(meter) {
    const instruments = royaltyInstruments(meter);

    return (signal, labels) => {
      if (isRoyaltySignal(signal)) {
        instruments.record(signal, labels);
      }
    };
  },
};
