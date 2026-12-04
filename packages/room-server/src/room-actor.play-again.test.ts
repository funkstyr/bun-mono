import { beforeEach, describe, expect, it } from "vitest";

import type { RoomRow } from "@projects/room-protocol/room-kind";
import { stateSnapshotPayload } from "@projects/room-protocol/royalty";
import { royaltyRoomKind } from "@projects/royalty/room";

import {
  eventsOfKind,
  makeConnection,
  makeIdCounter,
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

// Alice hosts slugHere; she opened the next Royalty Room `aliceNext`. Bob
// opened `bobsRoom`, and Alice a chat Room `aliceChat`.
beforeEach(async () => {
  testDb = await createTestDb();
  await seedUser(testDb, "alice", "Alice");
  await seedUser(testDb, "bob", "Bob");
  room = {
    id: "room-r",
    slug: "slugHere1",
    kind: "royalty",
    name: null,
    createdBy: "alice",
    createdAt: 0,
  };
  await seedRoom(testDb, room.id, room.slug, room.createdBy, "royalty");
  await seedRoom(testDb, "room-next", "aliceNext", "alice", "royalty");
  await seedRoom(testDb, "room-bob", "bobsRoom", "bob", "royalty");
  await seedRoom(testDb, "room-chat", "aliceChat", "alice", "chat");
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

function playAgain(nextSlug: string) {
  return { kind: "royalty.play_again", payload: { nextSlug }, intentId: "again" } as const;
}

// Alice (the host), Bob and an anonymous Spectator, attached to a closed Room.
async function closedRoom(actor: RoomActor): Promise<Array<CapturedConnection>> {
  const conns = [
    makeConnection("c-alice", "alice"),
    makeConnection("c-bob", "bob"),
    makeConnection("c-anon", null),
  ];

  for (const conn of conns) {
    // eslint-disable-next-line no-await-in-loop -- attach order sets Member slots
    await actor.attach(conn);
  }

  await actor.submit(conns[0]!, closeRoom);

  return conns;
}

function rejections(conn: CapturedConnection): Array<string> {
  return eventsOfKind(conn, "room.intent_rejected").map((e) => rejectionPayload(e).reason);
}

function lastTable(conn: CapturedConnection) {
  const tables = eventsOfKind(conn, "royalty.state_snapshot");

  return stateSnapshotPayload.assert(tables.at(-1)?.payload);
}

describe("RoomActor — Play again", () => {
  it("keeps every connection open after the close, so viewers can follow the host", async () => {
    const conns = await closedRoom(makeActor());

    expect(conns.map((c) => c.closed)).toEqual([false, false, false]);
  });

  it("tells every viewer, Spectators too, where the next Room is, then closes them", async () => {
    const actor = makeActor();
    const conns = await closedRoom(actor);

    await actor.submit(conns[0]!, playAgain("aliceNext"));

    for (const conn of conns) {
      expect(eventsOfKind(conn, "room.next").map((e) => e.payload)).toEqual([
        { slug: "aliceNext" },
      ]);
      expect(lastTable(conn).nextRoom).toBe("aliceNext");
      expect(conn.closed).toBe(true);
    }
  });

  it("refuses a next Room the host didn't create, of another kind, or that doesn't exist", async () => {
    const actor = makeActor();
    const [alice] = await closedRoom(actor);

    for (const slug of ["bobsRoom", "aliceChat", "nowhere1", room.slug]) {
      // eslint-disable-next-line no-await-in-loop -- one at a time
      await actor.submit(alice!, playAgain(slug));
    }

    expect(rejections(alice!)).toEqual([
      "invalid_next_room",
      "invalid_next_room",
      "invalid_next_room",
      "invalid_next_room",
    ]);
    expect(eventsOfKind(alice!, "room.next")).toEqual([]);
  });

  it("refuses Play again from anyone but the host", async () => {
    const actor = makeActor();
    const [, bob] = await closedRoom(actor);

    await actor.submit(bob!, playAgain("bobsRoom"));

    expect(rejections(bob!)).toEqual(["not_host"]);
  });

  it("refuses Play again into a closed Room's next Room once it is closed too", async () => {
    const next = new RoomActor(
      { ...room, id: "room-next", slug: "aliceNext" },
      roomKindModule("royalty"),
      { db: testDb, now: () => 1000, nextEventId: makeIdCounter() },
    );

    const host = makeConnection("c-next", "alice");
    await next.attach(host);
    await next.submit(host, closeRoom);

    const actor = makeActor();
    const [alice] = await closedRoom(actor);
    await actor.submit(alice!, playAgain("aliceNext"));

    expect(rejections(alice!)).toEqual(["invalid_next_room"]);
  });

  it("refuses Play again in a Room that is still open", async () => {
    const actor = makeActor();
    const alice = makeConnection("c-alice", "alice");

    await actor.attach(alice);
    await actor.submit(alice, playAgain("aliceNext"));

    expect(rejections(alice)).toEqual(["room_not_closed"]);
  });

  it("refuses a second Play again on a rebuilt Room without looking the Room up", async () => {
    const first = makeActor();
    const [alice] = await closedRoom(first);
    await first.submit(alice!, playAgain("aliceNext"));

    const rebuilt = makeActor();
    const back = makeConnection("c-alice-2", "alice");
    await rebuilt.attach(back);
    // Not a Room of hers: a lookup would say invalid_next_room.
    await rebuilt.submit(back, playAgain("bobsRoom"));

    expect(rejections(back)).toEqual(["next_room_set"]);
  });

  it("still refuses every other intent once closed", async () => {
    const actor = makeActor();
    const [, bob] = await closedRoom(actor);

    await actor.submit(bob!, { kind: "royalty.claim_seat", payload: {}, intentId: "claim" });

    expect(rejections(bob!)).toEqual(["room_closed"]);
  });

  it("tells a viewer who reconnects afterwards, even to a Room rebuilt from its log", async () => {
    const first = makeActor();
    const [alice] = await closedRoom(first);
    await first.submit(alice!, playAgain("aliceNext"));

    const rebuilt = makeActor();
    const back = makeConnection("c-bob-2", "bob");
    await rebuilt.attach(back);

    expect(lastTable(back).nextRoom).toBe("aliceNext");
  });
});
