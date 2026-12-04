import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";

import { eventEnvelope } from "@projects/room-protocol/envelope";
import type { EventEnvelope } from "@projects/room-protocol/envelope";

import { rejectionPayload } from "./_room-actor-test-utils";
import { createTestDb, seedRoom, seedUser } from "./_test-utils";
import type { TestDb } from "./_test-utils";
import { loadMembers } from "./member-presence";
import { getOrCreateActorBySlug, resetRegistryForTests } from "./room-registry";
import {
  authoriseRoomUpgrade,
  buildAuthRevalidator,
  closeAllRoomConnections,
  onRoomClose,
  onRoomMessage,
  onRoomOpen,
} from "./ws-upgrade";
import type { RoomUpgradeContext, SessionLookup, WsClose } from "./ws-upgrade";

const lookupSession = vi.fn<SessionLookup>();

let testDb: TestDb;

beforeEach(async () => {
  testDb = await createTestDb();
  resetRegistryForTests();
  lookupSession.mockReset();
  await seedUser(testDb, "alice", "Alice");
  await seedUser(testDb, "bob", "Bob");
  await seedRoom(testDb, "room-1", "abc", "alice");
});

afterEach(() => {
  resetRegistryForTests();
});

type OpenSocket = {
  ctx: RoomUpgradeContext;
  sent: Array<EventEnvelope>;
  send: (raw: string) => void;
  close: Mock<WsClose>;
};

async function open(userId: string): Promise<OpenSocket> {
  lookupSession.mockResolvedValueOnce(userId);

  const upgrade = await authoriseRoomUpgrade(new Request("http://localhost/ws/room/abc"), "abc", {
    db: testDb,
    lookupSession,
  });

  if (!upgrade.ok) {
    throw new Error("unexpected non-ok upgrade");
  }

  const sent: Array<EventEnvelope> = [];

  const send = (raw: string): void => {
    sent.push(eventEnvelope.assert(JSON.parse(raw)));
  };

  const close = vi.fn<WsClose>();

  await onRoomOpen(upgrade.ctx, send, close, { db: testDb });

  return { ctx: upgrade.ctx, sent, send, close };
}

async function lastSeenOf(userId: string): Promise<number | null | undefined> {
  return (await loadMembers(testDb, "room-1")).get(userId)?.lastSeenAt;
}

describe("onRoomMessage", () => {
  it("rejects an undecodable intent before it reaches the Room", async () => {
    const alice = await open("alice");
    const before = alice.sent.length;
    const unknown = JSON.stringify({ kind: "nope", payload: {}, intentId: "i-1" });

    await onRoomMessage(alice.ctx, unknown, alice.send, alice.close, { db: testDb });

    const [rejection] = alice.sent.slice(before);
    expect(rejection?.kind).toBe("room.intent_rejected");
    expect(rejection?.position).toBe(0);
    expect(rejectionPayload(rejection!)).toMatchObject({
      intentId: "i-1",
      reason: "unknown_intent_kind:nope",
    });
  });

  it("rejects a frame that isn't JSON with a rejection clients can decode", async () => {
    const alice = await open("alice");
    const before = alice.sent.length;

    await onRoomMessage(alice.ctx, "not json", alice.send, alice.close, { db: testDb });

    const [rejection] = alice.sent.slice(before);
    expect(rejectionPayload(rejection!)).toEqual({ intentId: "", reason: "invalid_json" });
  });

  it("routes room.leave to the actor, which removes the Member", async () => {
    const alice = await open("alice");
    const leave = JSON.stringify({ kind: "room.leave", payload: {}, intentId: "i-1" });

    await onRoomMessage(alice.ctx, leave, alice.send, alice.close, { db: testDb });

    expect((await loadMembers(testDb, "room-1")).has("alice")).toBe(false);
  });
});

describe("onRoomClose", () => {
  it("detaches the connection, recording the Member offline", async () => {
    const alice = await open("alice");
    expect(await lastSeenOf("alice")).toBeNull();

    onRoomClose(alice.ctx, { db: testDb });

    await vi.waitFor(async () => {
      expect(await lastSeenOf("alice")).not.toBeNull();
    });
  });
});

describe("buildAuthRevalidator", () => {
  it("re-reads the handshake's session as the current user, or null once it's gone", async () => {
    const lookup = vi
      .fn<SessionLookup>()
      .mockResolvedValueOnce("alice")
      .mockResolvedValueOnce(null);

    const revalidate = buildAuthRevalidator(new Request("http://localhost/ws/room/abc"), lookup);

    expect(await revalidate()).toEqual({ userId: "alice" });
    expect(await revalidate()).toBeNull();
  });
});

describe("closeAllRoomConnections", () => {
  it("closes every open Room socket with the given code and reason", async () => {
    const alice = await open("alice");
    const bob = await open("bob");

    await closeAllRoomConnections(1001, "server_shutdown", { db: testDb });

    expect(alice.close).toHaveBeenCalledWith(1001, "server_shutdown");
    expect(bob.close).toHaveBeenCalledWith(1001, "server_shutdown");
  });

  it("marks each Member offline before it resolves, so the TTL sweep can reclaim them", async () => {
    await open("alice");

    await closeAllRoomConnections(1001, "server_shutdown", { db: testDb });

    expect(await lastSeenOf("alice")).not.toBeNull();
  });

  it("detaches every connection from its actor", async () => {
    await open("alice");
    await open("bob");

    await closeAllRoomConnections(1001, "server_shutdown", { db: testDb });

    const found = await getOrCreateActorBySlug("abc", { db: testDb });
    expect(found?.actor.connectionCount).toBe(0);
  });
});
