import { beforeEach, describe, expect, it } from "vitest";

import type { RoomRow } from "@projects/room-protocol/room-kind";
import { stateSnapshotPayload } from "@projects/room-protocol/royalty";
import { royaltyRoomKind } from "@projects/royalty/room";

import {
  eventsOfKind,
  makeConnection,
  makeIdCounter,
  makeIntent,
  makeManualScheduler,
  rejectionPayload,
} from "./_room-actor-test-utils";
import type { CapturedConnection } from "./_room-actor-test-utils";
import { createTestDb, seedRoom, seedUser } from "./_test-utils";
import type { TestDb } from "./_test-utils";
import { RoomActor } from "./room-actor";
import { registerRoomKinds, roomKindModule } from "./room-kinds";

let testDb: TestDb;
let room: RoomRow;

beforeEach(async () => {
  testDb = await createTestDb();
  await seedUser(testDb, "alice", "Alice");
  await seedUser(testDb, "bob", "Bob");
  room = {
    id: "room-r",
    slug: "slug-r",
    kind: "royalty",
    name: null,
    createdBy: "alice",
    createdAt: 0,
  };
  await seedRoom(testDb, room.id, room.slug, room.createdBy, "royalty");
  registerRoomKinds([royaltyRoomKind]);
});

function makeActor(): RoomActor {
  return new RoomActor(room, roomKindModule("royalty"), {
    db: testDb,
    now: () => 1000,
    nextEventId: makeIdCounter(),
    schedule: makeManualScheduler().schedule,
    random: () => 0.25,
  });
}

const closeRoom = { kind: "royalty.close_room", payload: {}, intentId: "close" } as const;

// Alice (the host), Bob and an anonymous Spectator, all attached.
async function fullRoom(actor: RoomActor): Promise<Array<CapturedConnection>> {
  const conns = [
    makeConnection("c-alice", "alice"),
    makeConnection("c-bob", "bob"),
    makeConnection("c-anon", null),
  ];

  for (const conn of conns) {
    // eslint-disable-next-line no-await-in-loop -- attach order sets Member slots
    await actor.attach(conn);
  }

  return conns;
}

function rejections(conn: CapturedConnection): Array<string> {
  return eventsOfKind(conn, "room.intent_rejected").map((e) => rejectionPayload(e).reason);
}

describe("RoomActor — closing a Royalty Room", () => {
  it("refuses close_room from a Member who isn't the host and keeps everyone connected", async () => {
    const actor = makeActor();
    const conns = await fullRoom(actor);
    const [, bob] = conns;

    await actor.submit(bob!, closeRoom);

    expect(rejections(bob!)).toEqual(["not_host"]);
    expect(conns.map((c) => c.closed)).toEqual([false, false, false]);
  });

  it("broadcasts room.closed and each viewer's summary, and keeps them connected for Play again", async () => {
    const actor = makeActor();
    const conns = await fullRoom(actor);

    await actor.submit(conns[0]!, closeRoom);

    for (const conn of conns) {
      const closedAt = conn.events.findIndex((e) => e.kind === "room.closed");
      const lastTable = stateSnapshotPayload.assert(conn.events.at(-1)?.payload);

      expect(closedAt).toBeGreaterThanOrEqual(0);
      expect(lastTable.closed).toMatchObject({ gamesPlayed: 0 });
      expect(conn.closed).toBe(false);
    }
  });

  it("refuses every later intent, chat included, with room_closed", async () => {
    const actor = makeActor();
    const [alice] = await fullRoom(actor);

    await actor.submit(alice!, closeRoom);

    const back = makeConnection("c-alice-2", "alice");
    await actor.attach(back);
    await actor.submit(back, makeIntent("anyone?", "say"));
    await actor.submit(back, { kind: "royalty.claim_seat", payload: {}, intentId: "claim" });

    expect(rejections(back)).toEqual(["room_closed", "room_closed"]);
  });

  it("stays closed when the Room is rebuilt from its log", async () => {
    const [alice] = await fullRoom(makeActor());

    const first = makeActor();
    await first.attach(alice!);
    await first.submit(alice!, closeRoom);

    const rebuilt = makeActor();
    const back = makeConnection("c-alice-3", "alice");
    await rebuilt.attach(back);
    await rebuilt.submit(back, makeIntent("anyone?", "say"));

    expect(rejections(back)).toEqual(["room_closed"]);
  });
});

describe("RoomActor — an intent caught mid-flight by the close", () => {
  it("refuses a chat message whose checks were still running when the host closed the Room", async () => {
    const actor = makeActor();
    const alice = makeConnection("c-alice", "alice");

    const { promise: held, resolve } = Promise.withResolvers<{ userId: string }>();
    const release = (): void => resolve({ userId: "bob" });

    const bob = makeConnection("c-bob", "bob", () => held);

    await actor.attach(alice);
    await actor.attach(bob);

    const late = actor.submit(bob, makeIntent("too late", "say"));

    await actor.submit(alice, closeRoom);
    release();
    await late;

    expect(rejections(bob)).toEqual(["room_closed"]);
    expect(eventsOfKind(alice, "chat.message_sent")).toEqual([]);
  });
});
