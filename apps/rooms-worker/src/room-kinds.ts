import { tictactoeReducer } from "@projects/room-server/tictactoe-reducer";
import type { TicTacToeState } from "@projects/room-server/tictactoe-reducer";

import type { KindReducer } from "./room-session";

// What the Worker needs to host one Room kind: its reducer, and whether a
// game still has a seat for a newcomer (which keeps a public Room listed).
type KindRuntime<TState> = {
  reducer: KindReducer<TState>;
  hasOpenSeat(state: TState): boolean;
};

// The Room kinds this Worker can host. Royalty joins once its bots run on
// Durable Object alarms instead of `setTimeout`.
const kinds = {
  tictactoe: {
    reducer: tictactoeReducer,
    // O is seated by the first other guest to move on O's turn.
    hasOpenSeat(state: TicTacToeState): boolean {
      return state.players.O === null;
    },
  },
} satisfies Record<string, KindRuntime<unknown>>;

export type WorkerRoomKind = keyof typeof kinds;

export type RoomKindRuntime = KindRuntime<unknown>;

function isWorkerRoomKind(value: string): value is WorkerRoomKind {
  return Object.hasOwn(kinds, value);
}

export function roomKindOf(value: string | null): WorkerRoomKind | null {
  return value !== null && isWorkerRoomKind(value) ? value : null;
}

// Typed at `unknown` state: the RoomObject only ever hands a kind back the
// state its own reducer produced.
export function runtimeFor(kind: WorkerRoomKind): RoomKindRuntime {
  return kinds[kind];
}
