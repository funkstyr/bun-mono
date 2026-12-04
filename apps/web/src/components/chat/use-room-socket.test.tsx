import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  FakeWebSocket,
  forgetSockets,
  latestSocket,
  openedSockets,
} from "@projects/config/fake-websocket";
import { Toaster } from "@projects/core-ui/toaster";
import type { EventEnvelope } from "@projects/room-protocol/envelope";
import { decodeIntent } from "@projects/room-protocol/kinds";
import type { KnownEvent } from "@projects/room-protocol/kinds";

import { useRoomSocket } from "./use-room-socket";

// A frame's payload, typed by the protocol for its kind.
type PayloadOf<K extends KnownEvent["kind"]> = Extract<KnownEvent, { kind: K }>["payload"];

let position = 0;

function event<K extends KnownEvent["kind"]>(
  kind: K,
  payload: PayloadOf<K>,
  from: string | null = null,
): EventEnvelope {
  position += 1;

  return {
    kind,
    payload,
    id: `e${position}`,
    ts: 1_796_300_000_000,
    position,
    from,
    durable: true,
  };
}

const alice = { userId: "u_alice", slot: 0, displayName: "Alice", online: true, lastSeenAt: null };

function snapshot(recentEvents: Array<EventEnvelope>): string {
  return JSON.stringify(
    event("room.snapshot", {
      members: [alice],
      recentEvents,
      spectatorCount: 2,
      yourRole: "member",
      yourSlot: 0,
      yourUserId: "u_alice",
    }),
  );
}

// PartySocket opens its WebSocket asynchronously, and again after each drop.
async function socketNumber(count: number): Promise<void> {
  // Under waitFor's 1 s default this flakes on a loaded CI runner; stay
  // inside the test's own 5 s.
  await vi.waitFor(() => expect(openedSockets()).toBe(count), { timeout: 4000 });
}

async function connect() {
  const hook = renderHook(() => useRoomSocket("chat1"));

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
  it("shows the Room from its snapshot, then each new message", async () => {
    const { result } = await connect();

    act(() =>
      latestSocket().deliver(snapshot([event("chat.message_sent", { text: "hi" }, "u_alice")])),
    );

    expect(result.current.status).toBe("open");
    expect(result.current.chat).toMatchObject({
      myUserId: "u_alice",
      myRole: "member",
      spectatorCount: 2,
      members: [alice],
    });
    expect(result.current.chat.timeline).toHaveLength(1);

    act(() =>
      latestSocket().deliver(
        JSON.stringify(event("chat.message_sent", { text: "again" }, "u_alice")),
      ),
    );

    expect(result.current.chat.timeline.map((e) => e.payload)).toContainEqual({ text: "again" });
  });

  it("shows who is typing, and forgets them 3s after their last ping", async () => {
    vi.useFakeTimers();

    const { result } = await connect();

    act(() => latestSocket().deliver(snapshot([])));
    act(() => latestSocket().deliver(JSON.stringify(event("chat.typing", { userId: "u_bob" }))));

    expect(result.current.chat.typingUserIds).toEqual(["u_bob"]);

    await act(() => vi.advanceTimersByTimeAsync(3000));

    expect(result.current.chat.typingUserIds).toEqual([]);
  });

  it("shows a send rate-limit rejection as a toast", async () => {
    render(<Toaster />);

    await connect();

    act(() =>
      latestSocket().deliver(
        JSON.stringify(
          event("room.intent_rejected", { intentId: "i1", reason: "rate_limit_send_message" }),
        ),
      ),
    );

    expect(await screen.findByText(/Slow down a bit/)).toBeTruthy();
  });

  it("ignores a frame it can't decode", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const { result } = await connect();

    act(() => latestSocket().deliver(snapshot([])));
    act(() => latestSocket().deliver("not json"));
    act(() => latestSocket().deliver(JSON.stringify(event("chat.message_sent", { text: "" }))));

    expect(result.current.chat.timeline).toEqual([]);
    expect(warn).toHaveBeenCalledOnce();
  });

  it("reconnects after the connection drops, and shows the snapshot the Room sends again", async () => {
    vi.useFakeTimers();

    const { result } = await connect();

    act(() => latestSocket().drop());

    expect(result.current.status).toBe("closed");

    // PartySocket waits 3s before its first retry.
    await act(() => vi.advanceTimersByTimeAsync(3000));
    await socketNumber(2);

    act(() => latestSocket().accept());
    act(() => latestSocket().deliver(snapshot([])));

    expect(result.current.status).toBe("open");
    expect(result.current.chat.myUserId).toBe("u_alice");
  });

  it("sends messages and typing pings the Room can decode, at most one ping per 1.5s", async () => {
    const { result } = await connect();

    act(() => {
      result.current.actions.sendMessage("hello");
      result.current.actions.sendTypingPing();
      result.current.actions.sendTypingPing();
    });

    const decoded = latestSocket().sent.map((raw) => decodeIntent(raw));

    expect(decoded.map((d) => (d.ok ? d.value.kind : d.error))).toEqual([
      "chat.send_message",
      "chat.typing_ping",
    ]);
  });
});
