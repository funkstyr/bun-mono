import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTestDb, seedRoom, seedUser } from "./_test-utils";
import type { TestDb } from "./_test-utils";
import { resetRegistryForTests } from "./room-registry";
import { authoriseRoomUpgrade } from "./ws-upgrade";
import type { SessionLookup } from "./ws-upgrade";

// Faithful stand-in for the better-auth lookup: resolves the request's
// session to a userId (or null), injected through `UpgradeDeps.lookupSession`.
const lookupSession = vi.fn<SessionLookup>();

let testDb: TestDb;

beforeEach(async () => {
  testDb = await createTestDb();
  resetRegistryForTests();
  lookupSession.mockReset();
});

afterEach(() => {
  resetRegistryForTests();
});

function makeRequest(): Request {
  return new Request("http://localhost/ws/room/abc", {
    headers: { cookie: "session=test" },
  });
}

describe("authoriseRoomUpgrade", () => {
  it("returns ok with userId=null when there is no session — cookie-less spectator attach", async () => {
    await seedUser(testDb, "alice");
    await seedRoom(testDb, "room-1", "abc", "alice");
    lookupSession.mockResolvedValueOnce(null);

    const result = await authoriseRoomUpgrade(makeRequest(), "abc", { db: testDb, lookupSession });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.ctx.userId).toBeNull();
    expect(result.ctx.roomId).toBe("room-1");
  });

  it("returns 404 room_not_found for a valid session but missing slug", async () => {
    lookupSession.mockResolvedValueOnce("alice");

    const result = await authoriseRoomUpgrade(makeRequest(), "no-such-room", {
      db: testDb,
      lookupSession,
    });

    expect(result).toEqual({ ok: false, status: 404, reason: "room_not_found" });
  });

  it("returns ok with a fresh upgrade context for a valid session + existing room", async () => {
    await seedUser(testDb, "alice");
    await seedRoom(testDb, "room-1", "abc", "alice");
    lookupSession.mockResolvedValueOnce("alice");

    const result = await authoriseRoomUpgrade(makeRequest(), "abc", { db: testDb, lookupSession });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.ctx.userId).toBe("alice");
    expect(result.ctx.slug).toBe("abc");
    expect(result.ctx.roomId).toBe("room-1");
    expect(result.ctx.connectionId).toMatch(/^[A-Za-z0-9]{16}$/);
  });
});
