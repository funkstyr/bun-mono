import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";

import { createTestDb, seedRoom, seedUser } from "./_test-utils";
import type { TestDb } from "./_test-utils";
import { loadMembers } from "./member-presence";
import { getOrCreateActorBySlug, resetRegistryForTests } from "./room-registry";
import { authoriseRoomUpgrade, closeAllRoomConnections, onRoomOpen } from "./ws-upgrade";
import type { SessionLookup, WsClose } from "./ws-upgrade";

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

async function open(userId: string): Promise<Mock<WsClose>> {
  lookupSession.mockResolvedValueOnce(userId);

  const upgrade = await authoriseRoomUpgrade(new Request("http://localhost/ws/room/abc"), "abc", {
    db: testDb,
    lookupSession,
  });

  if (!upgrade.ok) {
    throw new Error("unexpected non-ok upgrade");
  }

  const close = vi.fn<WsClose>();
  await onRoomOpen(upgrade.ctx, () => undefined, close, { db: testDb });

  return close;
}

describe("closeAllRoomConnections", () => {
  it("closes every open Room socket with the given code and reason", async () => {
    const alice = await open("alice");
    const bob = await open("bob");

    await closeAllRoomConnections(1001, "server_shutdown", { db: testDb });

    expect(alice).toHaveBeenCalledWith(1001, "server_shutdown");
    expect(bob).toHaveBeenCalledWith(1001, "server_shutdown");
  });

  it("marks each Member offline before it resolves, so the TTL sweep can reclaim them", async () => {
    await open("alice");

    await closeAllRoomConnections(1001, "server_shutdown", { db: testDb });

    const members = await loadMembers(testDb, "room-1");
    expect(members.get("alice")?.lastSeenAt).not.toBeNull();
  });

  it("detaches every connection from its actor", async () => {
    await open("alice");
    await open("bob");

    await closeAllRoomConnections(1001, "server_shutdown", { db: testDb });

    const found = await getOrCreateActorBySlug("abc", { db: testDb });
    expect(found?.actor.connectionCount).toBe(0);
  });
});
