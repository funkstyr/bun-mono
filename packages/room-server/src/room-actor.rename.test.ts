import { beforeEach, describe, expect, it } from "vitest";

import type { RoomRow } from "@projects/room-protocol/room-kind";

import {
  eventsOfKind,
  makeConnection,
  makeIdCounter,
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

function makeActor(): RoomActor {
  return new RoomActor(room, chatRoomKind, {
    db: testDb,
    now: () => 1000,
    nextEventId: makeIdCounter(),
  });
}

describe("RoomActor.renameMember", () => {
  it("announces a connected Member's new name to every connection, as a transient event", async () => {
    const actor = makeActor();
    const alice = makeConnection("c-a", "alice");
    const bob = makeConnection("c-b", "bob");

    await actor.attach(alice);
    await actor.attach(bob);

    actor.renameMember("bob", "Robert");

    for (const conn of [alice, bob]) {
      const renamed = eventsOfKind(conn, "room.member_renamed");

      expect(renamed).toHaveLength(1);
      expect(renamed[0]).toMatchObject({
        payload: { userId: "bob", displayName: "Robert" },
        durable: false,
      });
    }
  });

  it("gives a later arrival's snapshot the new name", async () => {
    const actor = makeActor();

    await actor.attach(makeConnection("c-b", "bob"));
    actor.renameMember("bob", "Robert");

    const late = makeConnection("c-a", "alice");
    await actor.attach(late);

    const snap = late.events.find((e) => e.kind === "room.snapshot");
    const bob = snapshotPayload(snap!).members.find((m) => m.userId === "bob");

    expect(bob?.displayName).toBe("Robert");
  });

  it("says nothing for someone who isn't a Member, or whose name hasn't changed", async () => {
    const actor = makeActor();
    const alice = makeConnection("c-a", "alice");

    await actor.attach(alice);

    actor.renameMember("carol", "Caroline");
    actor.renameMember("alice", "Alice");

    expect(eventsOfKind(alice, "room.member_renamed")).toEqual([]);
  });
});
