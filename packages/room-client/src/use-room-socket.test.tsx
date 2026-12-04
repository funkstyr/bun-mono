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

import { useRoomSocket } from "./use-room-socket";
import type { UseRoomSocketOptions } from "./use-room-socket";

const socketOptionsFor = (slug: string) => ({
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

const EMPTY: StateSnapshotPayload["board"] = [null, null, null, null, null, null, null, null, null];

function board(cells: StateSnapshotPayload["board"]): StateSnapshotPayload {
  return {
    gameNumber: 1,
    board: cells,
    status: { kind: "playing", turn: "O" },
    players: { X: "u_alice", O: "u_bob" },
    mySide: "O",
  };
}

const COPY = new Map([
  ["not_your_turn", "It isn't your turn yet."],
  ["not_seated", "Take a seat to play."],
]);

type Options = UseRoomSocketOptions<"tictactoe.state_snapshot">;

const defaults: Options = {
  slug: "ttt1",
  socketOptionsFor,
  snapshotKind: "tictactoe.state_snapshot",
  rejectionCopy: (reason) => COPY.get(reason) ?? null,
};

// PartySocket opens its WebSocket asynchronously, and again after each drop.
async function socketNumber(count: number): Promise<void> {
  await vi.waitFor(() => expect(openedSockets()).toBe(count));
}

async function connect(overrides: Partial<Options> = {}) {
  const hook = renderHook((options: Options) => useRoomSocket(options), {
    initialProps: { ...defaults, ...overrides },
  });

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

describe("useRoomSocket", () => {
  it("opens the socket the app's options pick for the slug", async () => {
    await connect();

    expect(latestSocket().url).toMatch(/^wss:\/\/rooms\.example\/ws\/room\/ttt1/);
  });

  it("is connecting, then open once the Room accepts", async () => {
    const { result } = renderHook(() => useRoomSocket(defaults));

    expect(result.current.connection).toBe("connecting");

    await socketNumber(1);

    act(() => latestSocket().accept());

    expect(result.current.connection).toBe("open");
  });

  it("keeps the latest snapshot of its kind", async () => {
    const { result } = await connect();

    expect(result.current.snapshot).toBeNull();

    act(() => latestSocket().deliver(frame("tictactoe.state_snapshot", board(EMPTY))));
    act(() =>
      latestSocket().deliver(frame("tictactoe.state_snapshot", board(["X", ...EMPTY.slice(1)]))),
    );

    expect(result.current.snapshot?.board[0]).toBe("X");
  });

  it("has no snapshot when no kind is asked for", async () => {
    const { result } = renderHook(() => useRoomSocket({ slug: "ttt1", socketOptionsFor }));

    await socketNumber(1);

    act(() => latestSocket().accept());
    act(() => latestSocket().deliver(frame("tictactoe.state_snapshot", board(EMPTY))));

    expect(result.current.snapshot).toBeNull();
  });

  it("hands every decoded event to onEvent", async () => {
    const onEvent = vi.fn<(event: KnownEvent) => void>();

    await connect({ onEvent });

    act(() => latestSocket().deliver(frame("chat.typing", { userId: "u_bob" })));

    expect(onEvent).toHaveBeenCalledWith(expect.objectContaining({ kind: "chat.typing" }));
  });

  it("shows a rejection the copy knows as a toast", async () => {
    render(<Toaster />);

    await connect();

    act(() =>
      latestSocket().deliver(
        frame("room.intent_rejected", { intentId: "i1", reason: "not_your_turn" }),
      ),
    );

    expect(await screen.findByText("It isn't your turn yet.")).toBeTruthy();
  });

  it("shows no toast for a rejection the copy leaves out", async () => {
    render(<Toaster />);

    await connect();

    act(() =>
      latestSocket().deliver(
        frame("room.intent_rejected", { intentId: "i1", reason: "auth_lost" }),
      ),
    );
    act(() =>
      latestSocket().deliver(
        frame("room.intent_rejected", { intentId: "i2", reason: "not_seated" }),
      ),
    );

    await screen.findByText("Take a seat to play.");

    expect(screen.queryByText(/auth_lost/)).toBeNull();
  });

  it("ignores a frame it can't decode, warning only when it was JSON", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const { result } = await connect();

    act(() => latestSocket().deliver(frame("tictactoe.state_snapshot", board(EMPTY))));
    act(() => latestSocket().deliver("{"));
    act(() => latestSocket().deliver(UNDECODABLE_BOARD));

    expect(result.current.snapshot?.board).toEqual(EMPTY);
    expect(warn).toHaveBeenCalledOnce();
  });

  it("reconnects after the connection drops", async () => {
    vi.useFakeTimers();

    const { result } = await connect();

    act(() => latestSocket().drop());

    expect(result.current.connection).toBe("closed");

    // PartySocket waits 3s before its first retry.
    await act(() => vi.advanceTimersByTimeAsync(3000));
    await socketNumber(2);

    act(() => latestSocket().accept());

    expect(result.current.connection).toBe("open");
  });

  it("is unavailable once three tries in a row fail, and live again when one opens", async () => {
    vi.useFakeTimers();

    const { result } = renderHook(() => useRoomSocket(defaults));

    // The host refuses the first handshake: one failure is only a reconnect.
    await socketNumber(1);
    act(() => latestSocket().drop());

    expect(result.current.connection).toBe("closed");

    // Its retries go unanswered too, each timing out (e.g. a host over its
    // daily limits).
    await act(() => vi.advanceTimersByTimeAsync(30_000));

    expect(openedSockets()).toBeGreaterThanOrEqual(3);
    expect(result.current.connection).toBe("unavailable");

    // The next try the host answers.
    const before = openedSockets();

    await act(() => vi.advanceTimersByTimeAsync(30_000));
    await vi.waitFor(() => expect(openedSockets()).toBeGreaterThan(before));

    act(() => latestSocket().accept());

    expect(result.current.connection).toBe("open");
  });

  it("keeps reconnecting to a closed Room, so a viewer still learns the next one", async () => {
    vi.useFakeTimers();

    await connect();

    act(() => latestSocket().deliver(frame("room.closed", {})));
    act(() => latestSocket().drop());

    await act(() => vi.advanceTimersByTimeAsync(30_000));

    expect(openedSockets()).toBeGreaterThan(1);
  });

  it("stops reconnecting once the host has moved everyone to the next Room", async () => {
    vi.useFakeTimers();

    const { result } = await connect();

    act(() => latestSocket().deliver(frame("room.closed", {})));
    act(() => latestSocket().deliver(frame("room.next", { slug: "Kq7mZp2rTx" })));
    act(() => latestSocket().deliver(frame("tictactoe.state_snapshot", board(EMPTY))));
    act(() => latestSocket().drop());

    await act(() => vi.advanceTimersByTimeAsync(30_000));

    expect(openedSockets()).toBe(1);
    expect(result.current.connection).toBe("closed");
    expect(result.current.snapshot?.board).toEqual(EMPTY);
  });

  it("sends intents the Room can decode, each with its own intent id", async () => {
    const { result } = await connect();

    act(() => {
      result.current.send({ kind: "tictactoe.move", payload: { cell: 4 } });
      result.current.send({ kind: "tictactoe.rematch", payload: {} });
    });

    const decoded = latestSocket().sent.map((raw) => decodeIntent(raw));
    const ids = decoded.map((d) => (d.ok ? d.value.intentId : d.error));

    expect(decoded.map((d) => (d.ok ? d.value.kind : d.error))).toEqual([
      "tictactoe.move",
      "tictactoe.rematch",
    ]);
    expect(new Set(ids).size).toBe(2);
  });

  it("starts fresh on another slug: a new socket, connecting, no snapshot", async () => {
    const { result, rerender } = await connect();

    const first = latestSocket();

    act(() => first.deliver(frame("tictactoe.state_snapshot", board(EMPTY))));

    rerender({ ...defaults, slug: "ttt2" });

    expect(result.current.connection).toBe("connecting");
    expect(result.current.snapshot).toBeNull();
    expect(first.readyState).toBe(FakeWebSocket.CLOSED);

    await socketNumber(2);

    expect(latestSocket().url).toMatch(/\/ws\/room\/ttt2/);
  });

  it("closes the socket when unmounted", async () => {
    const { unmount } = await connect();

    unmount();

    expect(latestSocket().readyState).toBe(FakeWebSocket.CLOSED);
  });
});
