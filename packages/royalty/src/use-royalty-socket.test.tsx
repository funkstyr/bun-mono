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
import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import { useRoyaltySocket } from "./use-royalty-socket";

const socketOptions = (slug: string) => ({ host: "rooms.example", room: slug });

// A frame's payload, typed by the protocol for its kind.
type PayloadOf<K extends KnownEvent["kind"]> = Extract<KnownEvent, { kind: K }>["payload"];

let position = 0;

// One server → client frame, as the Room sends it.
function frame<K extends KnownEvent["kind"]>(
  kind: K,
  payload: PayloadOf<K>,
  durable = false,
): string {
  position += 1;

  return JSON.stringify({
    kind,
    payload,
    id: `e${position}`,
    ts: 1_796_300_000_000,
    position,
    from: null,
    durable,
  });
}

// A Table frame the protocol rejects: no such phase.
const UNDECODABLE_TABLE = JSON.stringify({
  kind: "royalty.state_snapshot",
  payload: { phase: "nonsense" },
  id: "bad",
  ts: 0,
  position: 0,
  from: null,
  durable: false,
});

const bots: StateSnapshotPayload["seats"] = [0, 1, 2, 3].map((seat) => ({
  seat,
  occupant: { kind: "bot", strategy: "easy" },
  cardCount: 0,
  finished: false,
  passed: false,
}));

function table(overrides: Partial<StateSnapshotPayload>): StateSnapshotPayload {
  return {
    phase: "waiting",
    gameNumber: 0,
    turn: null,
    seats: bots,
    top: null,
    lastPlayer: null,
    log: [],
    titles: null,
    mySeat: null,
    myHand: null,
    ...overrides,
  };
}

// PartySocket opens its WebSocket asynchronously, and again after each drop.
async function socketNumber(count: number): Promise<void> {
  await vi.waitFor(() => expect(openedSockets()).toBe(count));
}

async function connect() {
  const hook = renderHook(() => useRoyaltySocket("roy1", socketOptions));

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

function chatCopy(reason: string): string | null {
  return reason === "rate_limit_send_message" ? "Slow down." : null;
}

describe("useRoyaltySocket", () => {
  it("shows the Table from the snapshot the Room sends on connect, then each later one", async () => {
    const { result } = await connect();

    expect(result.current.connection).toBe("open");
    expect(result.current.table).toBeNull();

    act(() => latestSocket().deliver(frame("royalty.state_snapshot", table({ waiting: 1 }))));

    expect(result.current.table?.waiting).toBe(1);

    act(() => latestSocket().deliver(frame("royalty.state_snapshot", table({ waiting: 3 }))));

    expect(result.current.table?.waiting).toBe(3);
  });

  it("shows a rejection as a toast", async () => {
    render(<Toaster />);

    await connect();

    act(() =>
      latestSocket().deliver(
        frame("room.intent_rejected", { intentId: "i1", reason: "queue_full" }),
      ),
    );

    expect(await screen.findByText("The queue is full. You can keep watching.")).toBeTruthy();
  });

  it.each([
    ["rate_limit_game_action", "Slow down a bit — that's 30 moves in 10s."],
    ["rate_limit_tribute", "Slow down a bit — that's 10 tribute picks in 10s."],
    ["not_host", "Only the host can do that."],
    ["invalid_next_room", "That next Room isn't one of yours."],
    ["room_closed", "This Room is closed."],
  ])("shows %s as a toast", async (reason, copy) => {
    render(<Toaster />);

    await connect();

    act(() => latestSocket().deliver(frame("room.intent_rejected", { intentId: "i1", reason })));

    expect(await screen.findByText(copy)).toBeTruthy();
  });

  it("ignores a frame it can't decode", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const { result } = await connect();

    act(() => latestSocket().deliver(frame("royalty.state_snapshot", table({ waiting: 2 }))));
    act(() => latestSocket().deliver("not json"));
    act(() => latestSocket().deliver(UNDECODABLE_TABLE));

    expect(result.current.table?.waiting).toBe(2);
  });

  it("reconnects after the connection drops, and shows the Table the Room sends again", async () => {
    vi.useFakeTimers();

    const { result } = await connect();

    act(() => latestSocket().drop());

    expect(result.current.connection).toBe("closed");

    // PartySocket waits 3s before its first retry.
    await act(() => vi.advanceTimersByTimeAsync(3000));
    await socketNumber(2);

    act(() => latestSocket().accept());
    act(() => latestSocket().deliver(frame("royalty.state_snapshot", table({ gameNumber: 4 }))));

    expect(result.current.connection).toBe("open");
    expect(result.current.table?.gameNumber).toBe(4);
  });

  it("sends each action as an intent the Room can decode", async () => {
    const { result } = await connect();

    act(() => {
      result.current.claim();
      result.current.start();
      result.current.play([{ rank: 7, suit: "H" }]);
      result.current.pass();
      result.current.release();
      result.current.ask({ rank: "2", suit: "H" });
      result.current.giveBack([{ rank: 3, suit: "C" }]);
      result.current.closeRoom();
      result.current.playAgain("Kq7mZp2rTx");
    });

    const decoded = latestSocket().sent.map((raw) => decodeIntent(raw));

    expect(decoded.map((d) => (d.ok ? d.value.kind : d.error))).toEqual([
      "royalty.claim_seat",
      "royalty.start",
      "royalty.play_hand",
      "royalty.pass",
      "royalty.release_seat",
      "royalty.tribute_ask",
      "royalty.tribute_return",
      "royalty.close_room",
      "royalty.play_again",
    ]);
  });

  it("shares the socket with the Room's chat: its events, its intents, its rejection copy", async () => {
    render(<Toaster />);

    const onEvent = vi.fn<(event: KnownEvent) => void>();

    const { result } = renderHook(() =>
      useRoyaltySocket("roy1", socketOptions, { onEvent, rejectionCopy: chatCopy }),
    );

    await socketNumber(1);

    act(() => latestSocket().accept());
    act(() => result.current.send({ kind: "chat.send_message", payload: { text: "gg" } }));
    act(() => latestSocket().deliver(frame("chat.message_sent", { text: "gg" }, true)));
    act(() =>
      latestSocket().deliver(
        frame("room.intent_rejected", { intentId: "i1", reason: "rate_limit_send_message" }),
      ),
    );

    const [sent] = latestSocket().sent.map((raw) => decodeIntent(raw));

    expect(sent?.ok && sent.value.kind).toBe("chat.send_message");
    expect(onEvent.mock.calls.map(([event]) => event.kind)).toContain("chat.message_sent");
    expect(await screen.findByText("Slow down.")).toBeTruthy();
  });
});
