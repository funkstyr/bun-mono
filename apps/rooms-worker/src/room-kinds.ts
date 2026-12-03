import { royaltyBotDriver } from "@projects/room-server/bot-driver";
import type { ActorIntent } from "@projects/room-server/room-actor";
import { royaltyReducer } from "@projects/room-server/royalty-reducer";
import type { RoyaltyState } from "@projects/room-server/royalty-reducer";
import { tictactoeReducer } from "@projects/room-server/tictactoe-reducer";
import type { TicTacToeState } from "@projects/room-server/tictactoe-reducer";
import type { RoomDriver } from "@projects/room-server/types";

import type { KindReducer, SeatFill } from "./room-session";

// What the Worker needs to host one Room kind: its reducer; whether a game
// still has a Seat for a newcomer (which keeps a public Room listed); the
// driver that feeds it synthetic intents (Royalty's bots), run on Durable
// Object alarms; and, for kinds with Seats, the intent that frees a gone
// guest's Seat.
type Runtime<TState> = {
  reducer: KindReducer<TState>;
  hasOpenSeat(state: TState): boolean;
  driver?: RoomDriver<TState, ActorIntent>;
  vacate?: (userId: string, intentId: string) => ActorIntent;
  // For kinds with Seats and a queue: how full the table is, for the Lobby.
  fill?(state: TState): SeatFill;
};

export type KindRuntime = Runtime<unknown>;

const kinds = {
  tictactoe: {
    reducer: tictactoeReducer,
    // O is seated by the first other guest to move on O's turn.
    hasOpenSeat(state: TicTacToeState): boolean {
      return state.players.O === null;
    },
  },
  royalty: {
    reducer: royaltyReducer,
    // A bot Seat nobody in the queue is already waiting for.
    hasOpenSeat(state: RoyaltyState): boolean {
      const botSeats = state.occupancy.filter((slot) => slot.kind === "bot").length;

      return botSeats > state.queue.length;
    },
    fill(state: RoyaltyState): SeatFill {
      const humanSeats = state.occupancy.filter((slot) => slot.kind === "human").length;

      return { humanSeats, queued: state.queue.length };
    },
    driver: royaltyBotDriver,
    vacate: (userId: string, intentId: string): ActorIntent => ({
      kind: "royalty.vacate",
      payload: { userId },
      intentId,
    }),
  },
} satisfies Record<string, KindRuntime>;

export type WorkerRoomKind = keyof typeof kinds;

function isWorkerRoomKind(value: string): value is WorkerRoomKind {
  return Object.hasOwn(kinds, value);
}

export function roomKindOf(value: string | null): WorkerRoomKind | null {
  return value !== null && isWorkerRoomKind(value) ? value : null;
}

// Typed at `unknown` state: the RoomObject only ever hands a kind back the
// state its own reducer produced.
export function runtimeFor(kind: WorkerRoomKind): KindRuntime {
  return kinds[kind];
}
