import { type } from "arktype";

// Wire shapes for the `tictactoe` Room kind. They mirror the pure engine's
// types in `@projects/tic-tac-toe/engine` (Side, Cell, Board, GameStatus)
// structurally, so the server can hand engine values straight to these.

const side = type("'X' | 'O'");

const cellIndex = type("0 <= number.integer <= 8");

const cell = side.or("null");

const winningLine = type([cellIndex, cellIndex, cellIndex]);

// A Member asks to mark `cell` for whichever side they play. The first
// non-X Member to move on O's turn claims O.
export const movePayload = type({ cell: cellIndex });

export type MovePayload = typeof movePayload.infer;

// Either player asks for another Game once the current one is decided.
export const rematchPayload = type({});

export type RematchPayload = typeof rematchPayload.infer;

export const movedPayload = type({ side, cell: cellIndex });

export type MovedPayload = typeof movedPayload.infer;

// A fresh board, with the players' sides swapped from the last Game.
export const gameStartedPayload = type({
  gameNumber: "number.integer >= 1",
  x: "string >= 1",
  o: "string >= 1",
});

export type GameStartedPayload = typeof gameStartedPayload.infer;

const status = type({ kind: "'playing'", turn: side })
  .or({ kind: "'won'", winner: side, line: winningLine })
  .or({ kind: "'draw'" });

// The board as one recipient sees it. Nothing is hidden in tic-tac-toe, so
// only `mySide` differs between recipients.
export const stateSnapshotPayload = type({
  gameNumber: "number.integer >= 1",
  board: cell.array().exactlyLength(9),
  status,
  players: { X: "string", O: "string | null" },
  mySide: side.or("null"),
});

export type StateSnapshotPayload = typeof stateSnapshotPayload.infer;
