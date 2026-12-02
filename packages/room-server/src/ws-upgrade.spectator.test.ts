import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { eventEnvelope } from "@projects/room-protocol/envelope";
import type { EventEnvelope } from "@projects/room-protocol/envelope";

import { rejectionPayload, snapshotPayload } from "./_room-actor-test-utils";
import { createTestDb, seedRoom, seedUser } from "./_test-utils";
import type { TestDb } from "./_test-utils";
import { resetRegistryForTests } from "./room-registry";
import { authoriseRoomUpgrade, onRoomOpen, onRoomMessage } from "./ws-upgrade";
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

type Captured = { sent: Array<EventEnvelope>; closed: { code: number; reason: string } | null };

function makeCaptures(): Captured & {
  send: (raw: string) => void;
  close: (code: number, reason: string) => void;
} {
  const captured: Captured = { sent: [], closed: null };

  return {
    ...captured,
    send: (raw: string) => {
      captured.sent.push(eventEnvelope.assert(JSON.parse(raw)));
    },
    close: (code: number, reason: string) => {
      captured.closed = { code, reason };
    },
    get sent() {
      return captured.sent;
    },
    get closed() {
      return captured.closed;
    },
  };
}

function makeRequest(cookie: string | null): Request {
  const headers: Record<string, string> = {};

  if (cookie !== null) {
    headers["cookie"] = cookie;
  }

  return new Request("http://localhost/ws/room/abc", { headers });
}

async function seed(): Promise<void> {
  await seedUser(testDb, "alice", "Alice");
  await seedUser(testDb, "bob", "Bob");
  await seedRoom(testDb, "room-1", "abc", "alice");
}

const chatIntent = (text: string, intentId: string): string =>
  JSON.stringify({ kind: "chat.send_message", payload: { text }, intentId });

const rejectionReason = (ev: EventEnvelope): string => rejectionPayload(ev).reason;

describe("WS upgrade — spectator paths", () => {
  it("anonymous attach receives a spectator snapshot; submitting any intent is rejected with spectator_cannot_act", async () => {
    await seed();
    lookupSession.mockResolvedValue(null);

    const upgrade = await authoriseRoomUpgrade(makeRequest(null), "abc", {
      db: testDb,
      lookupSession,
    });

    expect(upgrade.ok).toBe(true);

    if (!upgrade.ok) {
      return;
    }

    const ctx = upgrade.ctx;

    const caps = makeCaptures();
    await onRoomOpen(ctx, caps.send, caps.close, { db: testDb });

    const snap = caps.sent.find((e) => e.kind === "room.snapshot");
    expect(snap).toBeDefined();
    const snapPayload = snapshotPayload(snap!);
    expect(snapPayload.yourRole).toBe("spectator");
    expect(snapPayload.yourUserId).toBeNull();

    const before = caps.sent.length;
    await onRoomMessage(ctx, chatIntent("hi", "i-1"), caps.send, caps.close, { db: testDb });

    const newEvents = caps.sent.slice(before);
    expect(newEvents.map((e) => e.kind)).toEqual(["room.intent_rejected"]);
    expect(rejectionReason(newEvents[0]!)).toBe("spectator_cannot_act");
  });

  it("authenticated joiner attaching to a full Room downgrades to spectator; submitting an intent is rejected with room_full while every slot is taken", async () => {
    await seed();
    await seedUser(testDb, "carol", "Carol");
    await seedUser(testDb, "dave", "Dave");
    await seedUser(testDb, "eve", "Eve");

    // Fill the room with four authenticated members.
    for (const userId of ["alice", "bob", "carol", "dave"]) {
      lookupSession.mockResolvedValueOnce(userId);

      // eslint-disable-next-line no-await-in-loop -- sequential upgrades required to deterministically allocate slots 0..3
      const upgrade = await authoriseRoomUpgrade(makeRequest("session=" + userId), "abc", {
        db: testDb,
        lookupSession,
      });

      if (!upgrade.ok) {
        throw new Error("unexpected non-ok");
      }

      const caps = makeCaptures();
      // eslint-disable-next-line no-await-in-loop -- onRoomOpen completes the attach for the next iteration's slot
      await onRoomOpen(upgrade.ctx, caps.send, caps.close, { db: testDb });
    }

    // Eve is the 5th joiner. She has a session, so attach downgrades to Spectator (snapshot says so), and her submit attempt re-tries admission and fails room_full.
    lookupSession.mockResolvedValueOnce("eve");

    const upgrade = await authoriseRoomUpgrade(makeRequest("session=eve"), "abc", {
      db: testDb,
      lookupSession,
    });

    if (!upgrade.ok) {
      throw new Error("unexpected non-ok");
    }

    const ctx = upgrade.ctx;

    const caps = makeCaptures();
    await onRoomOpen(ctx, caps.send, caps.close, { db: testDb });

    const snap = caps.sent.find((e) => e.kind === "room.snapshot");
    expect(snapshotPayload(snap!).yourRole).toBe("spectator");

    const before = caps.sent.length;
    await onRoomMessage(ctx, chatIntent("hi", "i-full"), caps.send, caps.close, { db: testDb });

    const newEvents = caps.sent.slice(before);
    expect(newEvents.map((e) => e.kind)).toEqual(["room.intent_rejected"]);
    expect(rejectionReason(newEvents[0]!)).toBe("room_full");
  });
});
