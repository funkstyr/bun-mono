import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { MEMBERSHIP_CAP } from "@projects/room-protocol/limits";
import type { RoomRow } from "@projects/room-protocol/room-kind";
import { royaltyRoomKind } from "@projects/royalty/room";

import {
  makeConnection,
  makeIdCounter,
  makeIntent,
  makeManualScheduler,
  rejectionPayload,
  setupRoomTest,
  snapshotPayload,
} from "./_room-actor-test-utils";
import { seedRoom, seedUser } from "./_test-utils";
import type { TestDb } from "./_test-utils";
import { chatRoomKind } from "./chat-kind";
import { countMembershipsForUser } from "./member-presence";
import { RoomActor } from "./room-actor";
import { registerRoomKinds, roomKindModule } from "./room-kinds";

let testDb: TestDb;
let room: RoomRow;

beforeEach(async () => {
  ({ testDb, room } = await setupRoomTest());
});

// Pre-populates `MEMBERSHIP_CAP` rows for `alice` across fresh Rooms so she
// hits the cap when she next attempts to join one. The Rooms themselves
// are unrelated to the per-test target `room` — `alice` is *not* yet a
// Member of `room.id`.
async function fillCapForAlice(): Promise<void> {
  for (let i = 0; i < MEMBERSHIP_CAP; i++) {
    const roomId = `room-cap-${i}`;
    const slug = `cap-${i}`;
    // eslint-disable-next-line no-await-in-loop -- ordering of fixture inserts is fine
    await seedRoom(testDb, roomId, slug, "alice");
    // eslint-disable-next-line no-await-in-loop -- ordering of fixture inserts is fine
    await testDb.run(sql`
      INSERT INTO room_member (room_id, user_id, slot_index, joined_at, last_seen_at)
      VALUES (${roomId}, 'alice', 0, ${Date.now()}, NULL)
    `);
  }
}

describe("RoomActor — 10-Membership soft cap on WS attach", () => {
  it("downgrades a User already at the cap to Spectator with reason='membership_cap' on a new Room", async () => {
    await fillCapForAlice();

    const actor = new RoomActor(room, chatRoomKind, {
      db: testDb,
      now: () => 1000,
      nextEventId: makeIdCounter(),
    });

    const alice = makeConnection("c-a", "alice");
    await actor.attach(alice);

    expect(alice.events.map((e) => e.kind)).toEqual(["room.snapshot"]);
    const snap = snapshotPayload(alice.events[0]!);
    expect(snap.yourRole).toBe("spectator");
    expect(snap.yourSlot).toBeNull();
    expect(snap.reason).toBe("membership_cap");
  });

  it("does NOT downgrade a User who is already a Member of THIS Room, even if other rooms put them at the cap", async () => {
    // Alice is already a Member of `room` (the test fixture inserts no row;
    // seed one manually) and at the cap globally. Re-attaching should
    // keep her Membership, not flip to Spectator.
    await testDb.run(sql`
      INSERT INTO room_member (room_id, user_id, slot_index, joined_at, last_seen_at)
      VALUES (${room.id}, 'alice', 0, ${Date.now()}, NULL)
    `);

    // Add another 9 rooms to push her to 10 total.
    for (let i = 0; i < MEMBERSHIP_CAP - 1; i++) {
      const roomId = `room-cap-${i}`;
      const slug = `cap-${i}`;
      // eslint-disable-next-line no-await-in-loop -- ordering of fixture inserts is fine
      await seedRoom(testDb, roomId, slug, "alice");
      // eslint-disable-next-line no-await-in-loop -- ordering of fixture inserts is fine
      await testDb.run(sql`
        INSERT INTO room_member (room_id, user_id, slot_index, joined_at, last_seen_at)
        VALUES (${roomId}, 'alice', 0, ${Date.now()}, NULL)
      `);
    }

    const actor = new RoomActor(room, chatRoomKind, {
      db: testDb,
      now: () => 1000,
      nextEventId: makeIdCounter(),
    });

    const alice = makeConnection("c-a", "alice");
    await actor.attach(alice);

    const snapEvent = alice.events.find((e) => e.kind === "room.snapshot");
    expect(snapEvent).toBeDefined();
    const snap = snapshotPayload(snapEvent!);
    expect(snap.yourRole).toBe("member");
    expect(snap.yourSlot).toBe(0);
  });

  it("rejects a chat.send_message from a cap-downgraded Spectator with reason='membership_cap'", async () => {
    await fillCapForAlice();

    const actor = new RoomActor(room, chatRoomKind, {
      db: testDb,
      now: () => 1000,
      nextEventId: makeIdCounter(),
    });

    const alice = makeConnection("c-a", "alice");
    await actor.attach(alice);
    const before = alice.events.length;

    await actor.submit(alice, makeIntent("hi", "i-1"));

    const newEvents = alice.events.slice(before);
    expect(newEvents.map((e) => e.kind)).toEqual(["room.intent_rejected"]);
    expect(rejectionPayload(newEvents[0]!).reason).toBe("membership_cap");
  });
});

// Alice at the cap: one Royalty Room she hosts plus `MEMBERSHIP_CAP - 1` Chat Rooms.
async function fillCapWithHostedRoyaltyRoom(): Promise<RoomRow> {
  const royaltyRoom: RoomRow = {
    id: "room-royalty",
    slug: "slug-royalty",
    kind: "royalty",
    name: null,
    createdBy: "alice",
    createdAt: 0,
  };

  await seedRoom(testDb, royaltyRoom.id, royaltyRoom.slug, "alice", "royalty");
  await testDb.run(sql`
    INSERT INTO room_member (room_id, user_id, slot_index, joined_at, last_seen_at)
    VALUES (${royaltyRoom.id}, 'alice', 0, ${Date.now()}, NULL)
  `);

  for (let i = 0; i < MEMBERSHIP_CAP - 1; i++) {
    const roomId = `room-cap-${i}`;
    // eslint-disable-next-line no-await-in-loop -- ordering of fixture inserts is fine
    await seedRoom(testDb, roomId, `cap-${i}`, "alice");
    // eslint-disable-next-line no-await-in-loop -- ordering of fixture inserts is fine
    await testDb.run(sql`
      INSERT INTO room_member (room_id, user_id, slot_index, joined_at, last_seen_at)
      VALUES (${roomId}, 'alice', 0, ${Date.now()}, NULL)
    `);
  }

  return royaltyRoom;
}

async function hostClosesRoom(royaltyRoom: RoomRow): Promise<void> {
  registerRoomKinds([royaltyRoomKind]);

  const actor = new RoomActor(royaltyRoom, roomKindModule("royalty"), {
    db: testDb,
    now: () => 1000,
    nextEventId: makeIdCounter(),
    schedule: makeManualScheduler().schedule,
    random: () => 0.25,
  });

  const host = makeConnection("c-host", "alice");
  await actor.attach(host);
  await actor.submit(host, { kind: "royalty.close_room", payload: {}, intentId: "close" });

  expect(host.events.some((e) => e.kind === "room.closed")).toBe(true);
}

describe("RoomActor — a closed Room frees its Members' cap slot", () => {
  it("no longer counts a closed Room toward the cap", async () => {
    const royaltyRoom = await fillCapWithHostedRoyaltyRoom();
    expect(await countMembershipsForUser(testDb, "alice")).toBe(MEMBERSHIP_CAP);

    await hostClosesRoom(royaltyRoom);

    expect(await countMembershipsForUser(testDb, "alice")).toBe(MEMBERSHIP_CAP - 1);
  });

  it("lets a Member at the cap join a new Room once one of theirs is closed", async () => {
    const royaltyRoom = await fillCapWithHostedRoyaltyRoom();
    await hostClosesRoom(royaltyRoom);

    const actor = new RoomActor(room, chatRoomKind, {
      db: testDb,
      now: () => 1000,
      nextEventId: makeIdCounter(),
    });

    const alice = makeConnection("c-a", "alice");
    await actor.attach(alice);

    const snap = snapshotPayload(alice.events.find((e) => e.kind === "room.snapshot")!);
    expect(snap.yourRole).toBe("member");
    expect(snap.reason).toBeUndefined();
  });
});

describe("countMembershipsForUser", () => {
  it("counts only this User's rows across all Rooms (does not bleed across users)", async () => {
    // Seed extra users used only for cross-user isolation.
    await seedUser(testDb, "dave", "Dave");

    await testDb.run(sql`
      INSERT INTO room_member (room_id, user_id, slot_index, joined_at, last_seen_at)
      VALUES (${room.id}, 'alice', 0, ${Date.now()}, NULL)
    `);
    await testDb.run(sql`
      INSERT INTO room_member (room_id, user_id, slot_index, joined_at, last_seen_at)
      VALUES (${room.id}, 'bob', 1, ${Date.now()}, NULL)
    `);

    const aliceCount = await countMembershipsForUser(testDb, "alice");
    const bobCount = await countMembershipsForUser(testDb, "bob");
    const daveCount = await countMembershipsForUser(testDb, "dave");

    expect(aliceCount).toBe(1);
    expect(bobCount).toBe(1);
    expect(daveCount).toBe(0);
  });
});
