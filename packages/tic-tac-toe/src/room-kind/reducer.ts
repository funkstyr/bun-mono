import type { EventEnvelope, IntentEnvelope } from "@projects/room-protocol/envelope";
import type { KnownEvent } from "@projects/room-protocol/kinds";
import type {
  GameSignal,
  ReducerContext,
  ReducerResult,
  RoomReducer,
  RoomView,
} from "@projects/room-protocol/room-kind";
import type {
  GameStartedPayload,
  MovedPayload,
  MovePayload,
  RematchPayload,
  StateSnapshotPayload,
} from "@projects/room-protocol/tictactoe";

import { applyMove, emptyBoard, status } from "../engine";
import type { Board, Side } from "../engine";

type TicTacToeMoveIntent = IntentEnvelope & {
  kind: "tictactoe.move";
  payload: MovePayload;
};

type TicTacToeRematchIntent = IntentEnvelope & {
  kind: "tictactoe.rematch";
  payload: RematchPayload;
};

export type TicTacToeIntent = TicTacToeMoveIntent | TicTacToeRematchIntent;

type TicTacToeMovedEvent = EventEnvelope & {
  kind: "tictactoe.moved";
  payload: MovedPayload;
};

type TicTacToeGameStartedEvent = EventEnvelope & {
  kind: "tictactoe.game_started";
  payload: GameStartedPayload;
};

export type TicTacToeEvent = TicTacToeMovedEvent | TicTacToeGameStartedEvent;

// X is the Room's creator; O stays open until another Member moves on O's
// turn. Sides swap on every rematch, and X always opens.
type Players = { X: string; O: string | null };

// `startedAt` is when the current game's first move landed (null before it),
// so a finished game can report how long it took.
export type TicTacToeState = {
  gameNumber: number;
  board: Board;
  players: Players;
  startedAt: number | null;
};

type Result = ReducerResult<TicTacToeState, TicTacToeEvent>;

export const tictactoeReducer: RoomReducer<TicTacToeIntent, TicTacToeEvent, TicTacToeState> = {
  kind: "tictactoe",

  initialState(room): TicTacToeState {
    return startGame(1, room.createdBy, null);
  },

  rehydrate(state, durableEvents): TicTacToeState {
    let next = state;

    for (const event of durableEvents) {
      next = replay(next, event);
    }

    return next;
  },

  handle(state, intent, ctx): Result {
    switch (intent.kind) {
      case "tictactoe.move":
        return handleMove(state, intent.payload.cell, intent.intentId, ctx);
      case "tictactoe.rematch":
        return handleRematch(state, intent.intentId, ctx);
      default:
        // Another kind's intent routed here (the actor is kind-agnostic).
        return { ok: false, reason: "unsupported_intent" };
    }
  },

  view(state, viewerUserId): RoomView {
    return { kind: "tictactoe.state_snapshot", payload: snapshot(state, viewerUserId) };
  },
};

// `intentId` becomes the event's `replyTo`, so the mover can match the reply.
function handleMove(
  state: TicTacToeState,
  cell: number,
  intentId: string,
  ctx: ReducerContext,
): Result {
  const current = status(state.board);

  if (current.kind !== "playing") {
    return { ok: false, reason: "game_over" };
  }

  const players = seatPlayer(state.players, ctx.fromUserId, current.turn);
  const side = sideOf(players, ctx.fromUserId);

  // With O still open, a would-be O is only early, not shut out.
  if (side === null) {
    return { ok: false, reason: players.O === null ? "not_your_turn" : "not_a_player" };
  }

  if (side !== current.turn) {
    return { ok: false, reason: "not_your_turn" };
  }

  const board = applyMove(state.board, cell, side);

  if (board === state.board) {
    return { ok: false, reason: "illegal_move" };
  }

  const moved: TicTacToeMovedEvent = {
    ...eventBase(ctx),
    kind: "tictactoe.moved",
    payload: { side, cell },
    replyTo: intentId,
  };

  const startedAt = state.startedAt ?? ctx.now();
  const next: TicTacToeState = { ...state, board, players, startedAt };

  return { ok: true, state: next, emit: [moved], signals: signalsFor(state, next, ctx.now()) };
}

// A game starts on its first move and finishes on the move that decides it.
function signalsFor(before: TicTacToeState, after: TicTacToeState, now: number): Array<GameSignal> {
  const signals: Array<GameSignal> = [];

  if (before.startedAt === null) {
    signals.push({ kind: "game_started" });
  }

  const result = status(after.board);

  if (result.kind !== "playing") {
    signals.push({
      kind: "game_finished",
      outcome: result.kind === "draw" ? "draw" : result.winner === "X" ? "x_won" : "o_won",
      moves: after.board.filter((cell) => cell !== null).length,
      durationMs: now - (after.startedAt ?? now),
    });
  }

  return signals;
}

function handleRematch(state: TicTacToeState, intentId: string, ctx: ReducerContext): Result {
  if (status(state.board).kind === "playing") {
    return { ok: false, reason: "game_in_progress" };
  }

  const { X, O } = state.players;

  if (O === null || sideOf(state.players, ctx.fromUserId) === null) {
    return { ok: false, reason: "not_a_player" };
  }

  const gameNumber = state.gameNumber + 1;

  const started: TicTacToeGameStartedEvent = {
    ...eventBase(ctx),
    kind: "tictactoe.game_started",
    payload: { gameNumber, x: O, o: X },
    replyTo: intentId,
  };

  return { ok: true, state: startGame(gameNumber, O, X), emit: [started] };
}

// Hands the open O seat to `userId` when it is O's turn and they aren't X.
function seatPlayer(players: Players, userId: string, turn: Side): Players {
  if (turn !== "O" || players.O !== null || players.X === userId) {
    return players;
  }

  return { ...players, O: userId };
}

function sideOf(players: Players, userId: string): Side | null {
  if (players.X === userId) {
    return "X";
  }

  if (players.O === userId) {
    return "O";
  }

  return null;
}

function startGame(gameNumber: number, x: string, o: string | null): TicTacToeState {
  return { gameNumber, board: emptyBoard(), players: { X: x, O: o }, startedAt: null };
}

// Moves come from a Member, so their events carry the mover in `from`. The
// actor assigns `position`.
function eventBase(ctx: ReducerContext): Omit<EventEnvelope, "kind" | "payload"> {
  return { id: ctx.nextEventId(), ts: ctx.now(), position: 0, from: ctx.fromUserId, durable: true };
}

function replay(state: TicTacToeState, event: KnownEvent): TicTacToeState {
  if (event.kind === "tictactoe.game_started") {
    const { gameNumber, x, o } = event.payload;

    return startGame(gameNumber, x, o);
  }

  if (event.kind !== "tictactoe.moved") {
    return state;
  }

  const { side, cell } = event.payload;
  const players = event.from === null ? state.players : seatPlayer(state.players, event.from, side);

  const startedAt = state.startedAt ?? event.ts;

  return { ...state, board: applyMove(state.board, cell, side), players, startedAt };
}

function snapshot(state: TicTacToeState, viewerUserId: string | null): StateSnapshotPayload {
  return {
    gameNumber: state.gameNumber,
    board: [...state.board],
    status: wireStatus(state.board),
    players: { ...state.players },
    mySide: viewerUserId === null ? null : sideOf(state.players, viewerUserId),
  };
}

function wireStatus(board: Board): StateSnapshotPayload["status"] {
  const current = status(board);

  return current.kind === "won" ? { ...current, line: [...current.line] } : current;
}
