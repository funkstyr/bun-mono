import { describe, expect, it } from "vitest";

import type { RoomSignal, ReducerContext } from "@projects/room-protocol/room-kind";

import { makeIdCounter, makeRoom } from "./_room-actor-test-utils";
import { tictactoeReducer } from "./tictactoe-reducer";
import type { TicTacToeEvent, TicTacToeIntent, TicTacToeState } from "./tictactoe-reducer";

function ctx(fromUserId: string): ReducerContext {
  return { now: () => 100, nextEventId: makeIdCounter(), fromUserId };
}

function move(cell: number): TicTacToeIntent {
  return { kind: "tictactoe.move", payload: { cell }, intentId: `m-${cell}` };
}

const rematch: TicTacToeIntent = { kind: "tictactoe.rematch", payload: {}, intentId: "r-1" };

function fresh(): TicTacToeState {
  return tictactoeReducer.initialState({ ...makeRoom(), kind: "tictactoe", createdBy: "alice" });
}

type Step = { state: TicTacToeState; events: Array<TicTacToeEvent> };

// Applies `[userId, intent]` pairs in order, failing on any rejection.
function play(start: TicTacToeState, steps: Array<[string, TicTacToeIntent]>): Step {
  let state = start;
  const events: Array<TicTacToeEvent> = [];

  for (const [userId, intent] of steps) {
    const result = tictactoeReducer.handle(state, intent, ctx(userId));

    if (!result.ok) {
      throw new Error(result.reason);
    }

    state = result.state;
    events.push(...result.emit);
  }

  return { state, events };
}

function rejection(state: TicTacToeState, userId: string, intent: TicTacToeIntent): string {
  const result = tictactoeReducer.handle(state, intent, ctx(userId));

  return result.ok ? "accepted" : result.reason;
}

// Alice (X) takes the top row while Bob (O) plays the middle row.
const xWinsTopRow: Array<[string, TicTacToeIntent]> = [
  ["alice", move(0)],
  ["bob", move(3)],
  ["alice", move(1)],
  ["bob", move(4)],
  ["alice", move(2)],
];

describe("tictactoeReducer", () => {
  it("seats the Room's creator as X with O open", () => {
    expect(fresh().players).toEqual({ X: "alice", O: null });
  });

  it("lets X open and emits a durable moved event", () => {
    const { state, events } = play(fresh(), [["alice", move(4)]]);

    expect(state.board[4]).toBe("X");
    expect(events).toMatchObject([
      { kind: "tictactoe.moved", payload: { side: "X", cell: 4 }, from: "alice", durable: true },
    ]);
  });

  it("gives O to the first other Member who moves on O's turn", () => {
    const { state } = play(fresh(), [
      ["alice", move(0)],
      ["bob", move(4)],
    ]);

    expect(state.players).toEqual({ X: "alice", O: "bob" });
    expect(state.board[4]).toBe("O");
  });

  it("rejects a third Member once both sides are taken", () => {
    const { state } = play(fresh(), [
      ["alice", move(0)],
      ["bob", move(4)],
    ]);

    expect(rejection(state, "carol", move(8))).toBe("not_a_player");
  });

  it("rejects anyone but X on the opening move", () => {
    expect(rejection(fresh(), "bob", move(0))).toBe("not_your_turn");
  });

  it("rejects X moving twice in a row", () => {
    const { state } = play(fresh(), [["alice", move(0)]]);

    expect(rejection(state, "alice", move(1))).toBe("not_your_turn");
  });

  it("rejects a move onto a taken cell", () => {
    const { state } = play(fresh(), [["alice", move(0)]]);

    expect(rejection(state, "bob", move(0))).toBe("illegal_move");
  });

  it("rejects moves once the game is decided", () => {
    const { state } = play(fresh(), xWinsTopRow);

    expect(rejection(state, "bob", move(8))).toBe("game_over");
  });

  it("rejects a rematch while the game is in progress", () => {
    const { state } = play(fresh(), [
      ["alice", move(0)],
      ["bob", move(4)],
    ]);

    expect(rejection(state, "alice", rematch)).toBe("game_in_progress");
  });

  it("rejects a rematch from someone who isn't playing", () => {
    const { state } = play(fresh(), xWinsTopRow);

    expect(rejection(state, "carol", rematch)).toBe("not_a_player");
  });

  it("starts a rematch on a clear board with sides swapped", () => {
    const { state, events } = play(fresh(), [...xWinsTopRow, ["bob", rematch]]);

    expect(state.gameNumber).toBe(2);
    expect(state.players).toEqual({ X: "bob", O: "alice" });
    expect(state.board.every((c) => c === null)).toBe(true);
    expect(events.at(-1)).toMatchObject({
      kind: "tictactoe.game_started",
      payload: { gameNumber: 2, x: "bob", o: "alice" },
    });
  });

  it("rehydrates to the same state from its durable events", () => {
    const { state, events } = play(fresh(), [
      ...xWinsTopRow,
      ["bob", rematch],
      ["bob", move(8)],
      ["alice", move(0)],
    ]);

    const replayed = tictactoeReducer.rehydrate(fresh(), events);

    expect(replayed).toEqual(state);
  });

  it("shows each viewer their own side", () => {
    const { state } = play(fresh(), [
      ["alice", move(0)],
      ["bob", move(4)],
    ]);

    const view = (userId: string | null) => tictactoeReducer.view?.(state, userId)?.payload;

    expect(view("alice")).toMatchObject({ mySide: "X", status: { kind: "playing", turn: "X" } });
    expect(view("bob")).toMatchObject({ mySide: "O" });
    expect(view(null)).toMatchObject({ mySide: null, players: { X: "alice", O: "bob" } });
  });
});

// Plays `[userId, intent, atMs]` steps and collects the game signals each
// accepted step reports, so durations can be asserted against the clock.
function signalsOf(steps: Array<[string, TicTacToeIntent, number]>): Array<RoomSignal> {
  let state = fresh();
  const signals: Array<RoomSignal> = [];

  for (const [userId, intent, at] of steps) {
    const result = tictactoeReducer.handle(state, intent, {
      now: () => at,
      nextEventId: makeIdCounter(),
      fromUserId: userId,
    });

    if (!result.ok) {
      throw new Error(result.reason);
    }

    state = result.state;
    signals.push(...(result.signals ?? []));
  }

  return signals;
}

describe("tictactoeReducer game signals", () => {
  it("reports a game starting on its first move", () => {
    expect(signalsOf([["alice", move(4), 1000]])).toEqual([{ kind: "game_started" }]);
  });

  it("reports X's win with its move count and duration", () => {
    const signals = signalsOf([
      ["alice", move(0), 1000],
      ["bob", move(3), 2000],
      ["alice", move(1), 3000],
      ["bob", move(4), 4000],
      ["alice", move(2), 6500],
    ]);

    expect(signals.at(-1)).toEqual({
      kind: "game_finished",
      outcome: "x_won",
      moves: 5,
      durationMs: 5500,
    });
  });

  it("reports a full board with no line as a draw", () => {
    // X O X / X O O / O X X
    const order: Array<[string, number]> = [
      ["alice", 0],
      ["bob", 1],
      ["alice", 2],
      ["bob", 4],
      ["alice", 3],
      ["bob", 5],
      ["alice", 7],
      ["bob", 6],
      ["alice", 8],
    ];

    const signals = signalsOf(order.map(([user, cell], i) => [user, move(cell), i * 1000]));

    expect(signals.at(-1)).toMatchObject({ kind: "game_finished", outcome: "draw", moves: 9 });
  });

  it("reports nothing for moves in the middle of a game", () => {
    const signals = signalsOf([
      ["alice", move(0), 0],
      ["bob", move(3), 1],
      ["alice", move(1), 2],
    ]);

    expect(signals).toEqual([{ kind: "game_started" }]);
  });

  it("times a rematch from its own first move, not from the rematch", () => {
    const signals = signalsOf([
      ["alice", move(0), 0],
      ["bob", move(3), 1],
      ["alice", move(1), 2],
      ["bob", move(4), 3],
      ["alice", move(2), 4],
      ["bob", rematch, 10_000],
      // Bob plays X in the rematch.
      ["bob", move(0), 20_000],
      ["alice", move(3), 21_000],
      ["bob", move(1), 22_000],
      ["alice", move(4), 23_000],
      ["bob", move(2), 25_000],
    ]);

    expect(signals.filter((s) => s.kind === "game_started")).toHaveLength(2);
    expect(signals.at(-1)).toMatchObject({ outcome: "x_won", durationMs: 5000 });
  });
});

describe("tictactoeReducer replies", () => {
  it("tags a move's event with the intent it answers", () => {
    const result = tictactoeReducer.handle(fresh(), move(4), ctx("alice"));

    expect(result.ok && result.emit[0]?.replyTo).toBe("m-4");
  });

  it("tags a rematch's event with the intent it answers", () => {
    const { state } = play(fresh(), xWinsTopRow);
    const result = tictactoeReducer.handle(state, rematch, ctx("bob"));

    expect(result.ok && result.emit[0]?.replyTo).toBe("r-1");
  });
});
