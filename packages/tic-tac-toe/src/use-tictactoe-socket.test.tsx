import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  FakeWebSocket,
  forgetSockets,
  latestSocket,
  openedSockets,
} from "@projects/config/fake-websocket";
import { Toaster } from "@projects/core-ui/toaster";
import { decodeIntent } from "@projects/room-protocol/kinds";
import type { KnownEvent } from "@projects/room-protocol/kinds";
import type { StateSnapshotPayload } from "@projects/room-protocol/tictactoe";

import { useTicTacToeSocket } from "./use-tictactoe-socket";

const socketOptions = (slug: string) => ({
  host: "rooms.example",
  room: slug,
  basePath: `ws/room/${slug}`,
  protocol: "wss" as const,
});

// A frame's payload, typed by the protocol for its kind.
type PayloadOf<K extends KnownEvent["kind"]> = Extract<KnownEvent, { kind: K }>["payload"];

let position = 0;

// One server → client frame, as the Room sends it.
function frame<K extends KnownEvent["kind"]>(kind: K, payload: PayloadOf<K>): string {
  position += 1;

  return JSON.stringify({
    kind,
    payload,
    id: `e${position}`,
    ts: 1_796_300_000_000,
    position,
    from: null,
    durable: false,
  });
}

// A board frame the protocol rejects: the board isn't nine cells.
const UNDECODABLE_BOARD = JSON.stringify({
  kind: "tictactoe.state_snapshot",
  payload: { board: "full" },
  id: "bad",
  ts: 0,
  position: 0,
  from: null,
  durable: false,
});

function board(cells: StateSnapshotPayload["board"]): StateSnapshotPayload {
  return {
    gameNumber: 1,
    board: cells,
    status: { kind: "playing", turn: "O" },
    players: { X: "u_alice", O: "u_bob" },
    mySide: "O",
  };
}

const EMPTY: StateSnapshotPayload["board"] = [null, null, null, null, null, null, null, null, null];

// PartySocket opens its WebSocket asynchronously, and again after each drop.
async function socketNumber(count: number): Promise<void> {
  await vi.waitFor(() => expect(openedSockets()).toBe(count));
}

async function connect() {
  const hook = renderHook(() => useTicTacToeSocket("ttt1", socketOptions));

  await socketNumber(1);

  act(() => latestSocket().accept());

  return hook;
}

beforeEach(() => {
  vi.stubGlobal("WebSocket", FakeWebSocket);
});

afterEach(() => {
  cleanup();
  forgetSockets();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("useTicTacToeSocket", () => {
  it("shows the board from each snapshot the Room sends", async () => {
    const { result } = await connect();

    act(() => latestSocket().deliver(frame("tictactoe.state_snapshot", board(EMPTY))));
    act(() =>
      latestSocket().deliver(frame("tictactoe.state_snapshot", board(["X", ...EMPTY.slice(1)]))),
    );

    expect(result.current.connection).toBe("open");
    expect(result.current.snapshot?.board[0]).toBe("X");
  });

  it("shows a rejection as a toast", async () => {
    render(<Toaster />);

    await connect();

    act(() =>
      latestSocket().deliver(
        frame("room.intent_rejected", { intentId: "i1", reason: "not_a_player" }),
      ),
    );

    expect(
      await screen.findByText("Both sides are taken — you're watching this one."),
    ).toBeTruthy();
  });

  it("ignores a frame it can't decode", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const { result } = await connect();

    act(() => latestSocket().deliver(frame("tictactoe.state_snapshot", board(EMPTY))));
    act(() => latestSocket().deliver("{"));
    act(() => latestSocket().deliver(UNDECODABLE_BOARD));

    expect(result.current.snapshot?.board).toEqual(EMPTY);
  });

  it("reconnects after the connection drops, and shows the board the Room sends again", async () => {
    vi.useFakeTimers();

    const { result } = await connect();

    act(() => latestSocket().drop());

    expect(result.current.connection).toBe("closed");

    // PartySocket waits 3s before its first retry.
    await act(() => vi.advanceTimersByTimeAsync(3000));
    await socketNumber(2);

    act(() => latestSocket().accept());
    act(() => latestSocket().deliver(frame("tictactoe.state_snapshot", board(EMPTY))));

    expect(result.current.connection).toBe("open");
    expect(result.current.snapshot?.board).toEqual(EMPTY);
  });

  it("sends moves and rematches as intents the Room can decode", async () => {
    const { result } = await connect();

    act(() => {
      result.current.move(4);
      result.current.rematch();
    });

    const decoded = latestSocket().sent.map((raw) => decodeIntent(raw));

    expect(decoded.map((d) => (d.ok ? d.value.kind : d.error))).toEqual([
      "tictactoe.move",
      "tictactoe.rematch",
    ]);
  });
});
