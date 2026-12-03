import { beforeEach, describe, expect, it } from "vitest";

import { VACATE_GRACE_MS } from "@projects/room-protocol/limits";
import { stateSnapshotPayload } from "@projects/room-protocol/royalty";
import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import {
  eventsOfKind,
  makeConnection,
  makeIdCounter,
  makeManualScheduler,
} from "./_room-actor-test-utils";
import type { CapturedConnection, ManualScheduler } from "./_room-actor-test-utils";
import { createTestDb, seedRoom, seedUser } from "./_test-utils";
import type { TestDb } from "./_test-utils";
import { royaltyBotDriver } from "./bot-driver";
import { chatReducer } from "./chat-reducer";
import { RoomActor } from "./room-actor";
import { royaltyReducer } from "./royalty-reducer";
import type { RoomRow } from "./types";

// A signed-in Player whose last connection drops keeps their Seat (or queue
// spot) for VACATE_GRACE_MS; past it, the Room frees it with `royalty.vacate`,
// the same rule guest Rooms follow on the rooms-worker.

let testDb: TestDb;
let room: RoomRow;
let scheduler: ManualScheduler;

beforeEach(async () => {
  testDb = await createTestDb();
  scheduler = makeManualScheduler();

  for (const id of ["alice", "bob", "cat", "dan", "eve"]) {
    // eslint-disable-next-line no-await-in-loop -- fixture inserts in order
    await seedUser(testDb, id, id);
  }

  room = {
    id: "room-g",
    slug: "slug-g",
    kind: "royalty",
    name: null,
    createdBy: "alice",
    createdAt: 0,
  };
  await seedRoom(testDb, room.id, room.slug, room.createdBy, "royalty");
});

function makeActor(): RoomActor {
  return new RoomActor(room, royaltyReducer, {
    db: testDb,
    now: () => 1000,
    nextEventId: makeIdCounter(),
    driver: royaltyBotDriver,
    schedule: scheduler.schedule,
    random: () => 0.25,
  });
}

const claim = { kind: "royalty.claim_seat", payload: {}, intentId: "claim" } as const;

async function sitDown(actor: RoomActor, userId: string, connectionId = `c-${userId}`) {
  const conn = makeConnection(connectionId, userId);
  await actor.attach(conn);
  await actor.submit(conn, claim);

  return conn;
}

function latestTable(conn: CapturedConnection): StateSnapshotPayload {
  return stateSnapshotPayload.assert(eventsOfKind(conn, "royalty.state_snapshot").at(-1)?.payload);
}

function graceTimers(): number {
  return scheduler.pendingDelays().filter((delay) => delay === VACATE_GRACE_MS).length;
}

describe("RoomActor — disconnect grace for a Royalty Room", () => {
  it("a seated Player gone past the grace has their Seat handed to a bot", async () => {
    const actor = makeActor();
    await sitDown(actor, "alice");
    const bob = await sitDown(actor, "bob");

    await actor.detach(bob);

    expect(graceTimers()).toBe(1);

    await scheduler.runNext();

    const alice = makeConnection("c-alice-2", "alice");
    await actor.attach(alice);

    expect(latestTable(alice).seats[1]?.occupant).toEqual({ kind: "bot", strategy: "hard" });
    expect(eventsOfKind(alice, "room.snapshot")).toHaveLength(1);
  });

  it("a Player back within the grace keeps their Seat", async () => {
    const actor = makeActor();
    const alice = await sitDown(actor, "alice");

    await actor.detach(alice);

    const back = makeConnection("c-alice-2", "alice");
    await actor.attach(back);

    expect(graceTimers()).toBe(0);
    expect(latestTable(back).mySeat).toBe(0);
  });

  it("only the last of a Player's tabs closing starts the grace", async () => {
    const actor = makeActor();
    const first = await sitDown(actor, "alice", "tab-1");
    const second = makeConnection("tab-2", "alice");
    await actor.attach(second);

    await actor.detach(first);

    expect(graceTimers()).toBe(0);

    await actor.detach(second);

    expect(graceTimers()).toBe(1);
  });

  it("a queued Player gone past the grace leaves the queue", async () => {
    const actor = makeActor();

    for (const id of ["alice", "bob", "cat", "dan"]) {
      // eslint-disable-next-line no-await-in-loop -- Players sit one at a time
      await sitDown(actor, id);
    }

    const eve = await sitDown(actor, "eve");

    expect(latestTable(eve).queuePosition).toBe(1);

    await actor.detach(eve);
    await scheduler.runNext();

    const watcher = makeConnection("c-anon", null);
    await actor.attach(watcher);

    expect(latestTable(watcher).waiting).toBe(0);
  });

  it("a Room kind without Seats starts no grace", async () => {
    const chatRoom: RoomRow = { ...room, id: "room-c", slug: "slug-c", kind: "chat" };
    await seedRoom(testDb, chatRoom.id, chatRoom.slug, chatRoom.createdBy, "chat");

    const actor = new RoomActor(chatRoom, chatReducer, {
      db: testDb,
      now: () => 1000,
      schedule: scheduler.schedule,
    });

    const alice = makeConnection("c-alice", "alice");
    await actor.attach(alice);
    await actor.detach(alice);

    expect(scheduler.pendingDelays()).toEqual([]);
  });
});

// Leaving the Room (WS `room.leave` or the oRPC procedure) gives the Seat or
// queue spot up at once: a former Member must never hold a Seat the Game waits on.
describe("RoomActor — leaving a Royalty Room", () => {
  it("a seated Member who leaves has their Seat handed to a bot at once", async () => {
    const actor = makeActor();
    const alice = await sitDown(actor, "alice");
    await sitDown(actor, "bob");

    await actor.leave(alice, "i-leave");

    expect(latestTable(alice).seats[0]?.occupant).toEqual({ kind: "bot", strategy: "hard" });
    expect(latestTable(alice).mySeat).toBeNull();
  });

  it("a queued Member who leaves gives up their place in the queue", async () => {
    const actor = makeActor();

    for (const id of ["alice", "bob", "cat", "dan"]) {
      // eslint-disable-next-line no-await-in-loop -- Players sit one at a time
      await sitDown(actor, id);
    }

    const eve = await sitDown(actor, "eve");

    expect(latestTable(eve).queuePosition).toBe(1);

    await actor.leave(eve, "i-leave");

    expect(latestTable(eve).waiting).toBe(0);
  });

  it("leaving while away frees the Seat now and cancels the grace", async () => {
    const actor = makeActor();
    const alice = await sitDown(actor, "alice");
    const bob = await sitDown(actor, "bob");

    await actor.detach(bob);

    expect(graceTimers()).toBe(1);

    await actor.leaveAsMember("bob");

    expect(graceTimers()).toBe(0);
    expect(latestTable(alice).seats[1]?.occupant).toEqual({ kind: "bot", strategy: "hard" });
  });

  it("a Member without a Seat leaves cleanly", async () => {
    const actor = makeActor();
    const alice = makeConnection("c-alice", "alice");
    await actor.attach(alice);

    await actor.leave(alice, "i-leave");

    expect(eventsOfKind(alice, "room.intent_rejected")).toHaveLength(0);
    expect(eventsOfKind(alice, "room.member_left")).toHaveLength(1);
  });
});
