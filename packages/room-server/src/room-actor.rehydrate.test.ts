import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { roomEvent } from "@projects/db/schema/room";
import type { RoomRow } from "@projects/room-protocol/room-kind";

import {
  makeConnection,
  makeIdCounter,
  makeIntent,
  messageText,
  setupRoomTest,
  snapshotPayload,
} from "./_room-actor-test-utils";
import type { TestDb } from "./_test-utils";
import { chatRoomKind } from "./chat-kind";
import { RoomActor } from "./room-actor";

let testDb: TestDb;
let room: RoomRow;

beforeEach(async () => {
  ({ testDb, room } = await setupRoomTest());
});

describe("RoomActor — rehydration", () => {
  it("retries rehydration on the next attach after a failure", async () => {
    // An undecodable payload makes rehydration throw at JSON.parse.
    await testDb.insert(roomEvent).values({
      roomId: room.id,
      position: 0,
      id: "corrupt",
      kind: "chat.message_sent",
      fromUserId: "alice",
      payload: "{",
      ts: 0,
    });

    const actor = new RoomActor(room, chatRoomKind, {
      db: testDb,
      now: () => 100,
      nextEventId: makeIdCounter(),
    });

    await expect(actor.attach(makeConnection("c-1", "alice"))).rejects.toThrow("in JSON");

    await testDb.delete(roomEvent).where(eq(roomEvent.id, "corrupt"));

    const alice = makeConnection("c-2", "alice");
    await actor.attach(alice);

    const snap = alice.events.find((e) => e.kind === "room.snapshot")!;
    expect(snapshotPayload(snap).yourRole).toBe("member");
  });

  it("a fresh actor on the same DB replays prior chat events and reconstructs members", async () => {
    const first = new RoomActor(room, chatRoomKind, {
      db: testDb,
      now: () => 100,
      nextEventId: makeIdCounter(),
    });

    const c1 = makeConnection("c-1", "alice");
    await first.attach(c1);
    await first.submit(c1, makeIntent("one", "i-1"));
    await first.submit(c1, makeIntent("two", "i-2"));
    await first.detach(c1);

    const second = new RoomActor(room, chatRoomKind, {
      db: testDb,
      now: () => 200,
      nextEventId: makeIdCounter(),
    });

    const c2 = makeConnection("c-2", "bob");
    await second.attach(c2);

    const snap = c2.events.find((e) => e.kind === "room.snapshot")!;
    const payload = snapshotPayload(snap);
    // Members rehydrated: alice (offline, lastSeenAt set) and bob (online, just joined).
    expect(payload.members).toHaveLength(2);
    const alice = payload.members.find((m) => m.userId === "alice");
    const bob = payload.members.find((m) => m.userId === "bob");
    expect(alice?.online).toBe(false);
    expect(alice?.lastSeenAt).toBeTypeOf("number");
    expect(bob?.online).toBe(true);

    // Recent events include the two chat messages and the two member_joined
    // events from before — but not the transient member_online/offline.
    const chatMessages = payload.recentEvents.filter((e) => e.kind === "chat.message_sent");
    expect(chatMessages).toHaveLength(2);
    expect(messageText(chatMessages[0]!)).toBe("one");
    expect(messageText(chatMessages[1]!)).toBe("two");
  });
});
