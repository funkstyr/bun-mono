import { type } from "arktype";
import { describe, expect, it } from "vitest";

import { movePayload, stateSnapshotPayload } from "./tictactoe";

function validSnapshot() {
  return {
    gameNumber: 1,
    board: ["X", null, null, null, "O", null, null, null, null],
    status: { kind: "playing", turn: "X" },
    players: { X: "alice", O: "bob" },
    mySide: "X",
  };
}

describe("tictactoe payloads", () => {
  it("accepts a move on any of the nine cells", () => {
    expect(movePayload({ cell: 0 })).toEqual({ cell: 0 });
    expect(movePayload({ cell: 8 })).toEqual({ cell: 8 });
  });

  it("rejects a move off the board", () => {
    expect(movePayload({ cell: 9 })).toBeInstanceOf(type.errors);
    expect(movePayload({ cell: -1 })).toBeInstanceOf(type.errors);
    expect(movePayload({ cell: 1.5 })).toBeInstanceOf(type.errors);
  });

  it("accepts a snapshot of a game in progress", () => {
    expect(stateSnapshotPayload(validSnapshot())).toEqual(validSnapshot());
  });

  it("accepts a won game with its winning line", () => {
    const won = { ...validSnapshot(), status: { kind: "won", winner: "O", line: [2, 4, 6] } };

    expect(stateSnapshotPayload(won)).toEqual(won);
  });

  it("accepts an unclaimed O seat", () => {
    const open = { ...validSnapshot(), players: { X: "alice", O: null }, mySide: null };

    expect(stateSnapshotPayload(open)).toEqual(open);
  });

  it("rejects a board without nine cells", () => {
    expect(stateSnapshotPayload({ ...validSnapshot(), board: [null] })).toBeInstanceOf(type.errors);
  });
});
