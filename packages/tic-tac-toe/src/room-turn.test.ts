import { describe, expect, it } from "vitest";

import type { StateSnapshotPayload } from "@projects/room-protocol/tictactoe";

import { canMove, canRematch, turnPrompt } from "./room-turn";

function snap(overrides: Partial<StateSnapshotPayload> = {}): StateSnapshotPayload {
  return {
    gameNumber: 1,
    board: [null, null, null, null, null, null, null, null, null],
    status: { kind: "playing", turn: "X" },
    players: { X: "alice", O: "bob" },
    mySide: "X",
    ...overrides,
  };
}

const oToMove = { kind: "playing", turn: "O" } as const;

const xWon = { kind: "won", winner: "X", line: [0, 1, 2] } as const;

describe("turnPrompt", () => {
  it("tells the side to move that it's their turn", () => {
    expect(turnPrompt(snap())).toBe("Your turn");
  });

  it("tells the other side who it is waiting on", () => {
    expect(turnPrompt(snap({ mySide: "O" }))).toBe("Waiting for X");
  });

  it("invites a newcomer to take the open O seat", () => {
    const open = snap({ status: oToMove, players: { X: "alice", O: null }, mySide: null });

    expect(turnPrompt(open)).toBe("O is open — make a move to play");
  });

  it("asks a newcomer to wait for X's opening move", () => {
    expect(turnPrompt(snap({ players: { X: "alice", O: null }, mySide: null }))).toBe(
      "Waiting for X to open",
    );
  });

  it("names the result from each viewer's point of view", () => {
    expect(turnPrompt(snap({ status: xWon }))).toBe("You won!");
    expect(turnPrompt(snap({ status: xWon, mySide: "O" }))).toBe("You lost");
    expect(turnPrompt(snap({ status: xWon, mySide: null }))).toBe("X wins");
    expect(turnPrompt(snap({ status: { kind: "draw" } }))).toBe("Draw");
  });
});

describe("canMove", () => {
  it("allows the side to move", () => {
    expect(canMove(snap())).toBe(true);
  });

  it("blocks the side waiting", () => {
    expect(canMove(snap({ mySide: "O" }))).toBe(false);
  });

  it("allows a newcomer to claim the open O seat on O's turn", () => {
    expect(canMove(snap({ status: oToMove, players: { X: "alice", O: null }, mySide: null }))).toBe(
      true,
    );
  });

  it("blocks everyone once the game is decided", () => {
    expect(canMove(snap({ status: xWon }))).toBe(false);
  });
});

describe("canRematch", () => {
  it("lets either player rematch a decided game", () => {
    expect(canRematch(snap({ status: xWon, mySide: "O" }))).toBe(true);
  });

  it("hides rematch from Spectators and mid-game", () => {
    expect(canRematch(snap({ status: xWon, mySide: null }))).toBe(false);
    expect(canRematch(snap())).toBe(false);
  });
});
