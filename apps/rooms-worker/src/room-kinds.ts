import { tictactoeReducer } from "@projects/room-server/tictactoe-reducer";

import type { RoomReducerAny } from "./room-session";

// The Room kinds this Worker can host. Royalty joins once its bots run on
// Durable Object alarms instead of `setTimeout`.
const reducers = {
  tictactoe: tictactoeReducer,
} satisfies Record<string, RoomReducerAny>;

export type WorkerRoomKind = keyof typeof reducers;

function isWorkerRoomKind(value: string): value is WorkerRoomKind {
  return Object.hasOwn(reducers, value);
}

export function roomKindOf(value: string | null): WorkerRoomKind | null {
  return value !== null && isWorkerRoomKind(value) ? value : null;
}

export function reducerFor(kind: WorkerRoomKind): RoomReducerAny {
  return reducers[kind];
}
