import { describe, expect, it } from "vitest";

import type { ReducerContext } from "@projects/room-protocol/room-kind";

import { makeIdCounter, makeRoom } from "./_room-actor-test-utils";
import { tictactoeRoomKind } from "./tictactoe-kind";
import type { TicTacToeIntent, TicTacToeState } from "./tictactoe-reducer";

const { reducer } = tictactoeRoomKind;

function move(cell: number, intentId: string): TicTacToeIntent {
  return { kind: "tictactoe.move", payload: { cell }, intentId };
}

function ctx(fromUserId: string): ReducerContext {
  return { now: () => 0, nextEventId: makeIdCounter(), fromUserId };
}

function moved(state: TicTacToeState, intent: TicTacToeIntent, from: string): TicTacToeState {
  const result = reducer.handle(state, intent, ctx(from));

  if (!result.ok) {
    throw new Error(result.reason);
  }

  return result.state;
}

describe("tictactoeRoomKind", () => {
  it("has an open seat until a second player takes O", () => {
    const fresh = reducer.initialState({ ...makeRoom(), kind: "tictactoe", createdBy: "alice" });
    const afterX = moved(fresh, move(4, "i-1"), "alice");

    expect(tictactoeRoomKind.hasOpenSeat?.(afterX)).toBe(true);
    expect(tictactoeRoomKind.hasOpenSeat?.(moved(afterX, move(0, "i-2"), "bob"))).toBe(false);
  });
});
