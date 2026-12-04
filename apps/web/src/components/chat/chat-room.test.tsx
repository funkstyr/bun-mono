import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from "@tanstack/react-router";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  FakeWebSocket,
  forgetSockets,
  latestSocket,
  openedSockets,
} from "@projects/config/fake-websocket";
import type { KnownEvent } from "@projects/room-protocol/kinds";

import { ChatRoom } from "./chat-room";

type SnapshotPayload = Extract<KnownEvent, { kind: "room.snapshot" }>["payload"];

const alice = { userId: "u_alice", slot: 0, displayName: "Alice", online: true, lastSeenAt: null };

const bob = { userId: "u_bob", slot: 1, displayName: "Bob", online: false, lastSeenAt: 1 };

const hello: KnownEvent = {
  kind: "chat.message_sent",
  payload: { text: "hello room" },
  id: "m1",
  ts: 1_796_300_000_000,
  position: 1,
  from: "u_bob",
  durable: true,
};

function snapshot(overrides: Partial<SnapshotPayload>): string {
  const payload: SnapshotPayload = {
    members: [alice, bob],
    recentEvents: [hello],
    spectatorCount: 0,
    yourRole: "member",
    yourSlot: 0,
    yourUserId: "u_alice",
    ...overrides,
  };

  return JSON.stringify({
    kind: "room.snapshot",
    payload,
    id: "s1",
    ts: 1_796_300_000_000,
    position: 2,
    from: null,
    durable: false,
  });
}

const queryClient = new QueryClient();

// The Chat Room page in an in-memory router, its socket on a FakeWebSocket.
async function openRoom(frame: string): Promise<void> {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <ChatRoom slug="chat1" /> }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  // The socket opens after the router's first render, which can take well
  // over waitFor's 1 s default on a loaded CI runner.
  await vi.waitFor(() => expect(openedSockets()).toBe(1), { timeout: 4000 });

  act(() => latestSocket().accept());
  act(() => latestSocket().deliver(frame));
}

beforeEach(() => {
  vi.stubGlobal("WebSocket", FakeWebSocket);
});

afterEach(() => {
  cleanup();
  forgetSockets();
  vi.unstubAllGlobals();
});

describe("ChatRoom", () => {
  it("shows a Member the messages, the Members and the input", async () => {
    await openRoom(snapshot({ spectatorCount: 2 }));

    expect(await screen.findByText("hello room")).toBeTruthy();
    expect(screen.getByText("Members (2)")).toBeTruthy();
    expect(screen.getByText("(you)")).toBeTruthy();
    expect(screen.getByLabelText("offline")).toBeTruthy();
    expect(screen.getByText("+ 2 watching")).toBeTruthy();
    expect(screen.getByLabelText("Message")).toBeTruthy();
  });

  it("asks an anonymous Spectator to sign in to send", async () => {
    await openRoom(snapshot({ yourRole: "spectator", yourSlot: null, yourUserId: null }));

    expect(await screen.findByText("hello room")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign in to send" })).toBeTruthy();
    expect(screen.queryByLabelText("Message")).toBeNull();
  });

  it("tells a signed-in Spectator the Room is full", async () => {
    await openRoom(snapshot({ yourRole: "spectator", yourSlot: null, yourUserId: "u_carol" }));

    expect(await screen.findByText(/This Room is full/)).toBeTruthy();
    expect(screen.getByText("Waiting for a slot to open up...")).toBeTruthy();
  });

  it("prompts a Member of too many Rooms to leave one", async () => {
    await openRoom(
      snapshot({
        yourRole: "spectator",
        yourSlot: null,
        yourUserId: "u_carol",
        reason: "membership_cap",
      }),
    );

    expect(await screen.findByText(/already a Member of 10 Rooms/)).toBeTruthy();
  });
});
