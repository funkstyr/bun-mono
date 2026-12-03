import { beforeEach, describe, expect, it } from "vitest";

import type { RoomRow } from "@projects/room-protocol/room-kind";
import type { ActorIntent } from "@projects/room-protocol/room-kind";
import { stateSnapshotPayload } from "@projects/room-protocol/tictactoe";
import type { StateSnapshotPayload } from "@projects/room-protocol/tictactoe";
import { tictactoeRoomKind } from "@projects/tic-tac-toe/room";

import {
  eventsOfKind,
  makeConnection,
  makeIdCounter,
  rejectionPayload,
} from "./_room-actor-test-utils";
import type { CapturedConnection } from "./_room-actor-test-utils";
import { createTestDb, seedRoom, seedUser } from "./_test-utils";
import type { TestDb } from "./_test-utils";
import { RoomActor } from "./room-actor";

let testDb: TestDb;
let room: RoomRow;

beforeEach(async () => {
  testDb = await createTestDb();
  await seedUser(testDb, "alice", "Alice");
  await seedUser(testDb, "bob", "Bob");
  room = {
    id: "room-t",
    slug: "slug-t",
    kind: "tictactoe",
    name: null,
    createdBy: "alice",
    createdAt: 0,
  };
  await seedRoom(testDb, room.id, room.slug, room.createdBy, "tictactoe");
});

function makeActor(): RoomActor {
  return new RoomActor(room, tictactoeRoomKind, {
    db: testDb,
    now: () => 1000,
    nextEventId: makeIdCounter(),
  });
}

function move(cell: number): ActorIntent {
  return { kind: "tictactoe.move", payload: { cell }, intentId: `m-${cell}` };
}

function latestBoard(conn: CapturedConnection): StateSnapshotPayload {
  const last = eventsOfKind(conn, "tictactoe.state_snapshot").at(-1);

  if (last === undefined) {
    throw new Error("no state_snapshot received");
  }

  return stateSnapshotPayload.assert(last.payload);
}

describe("RoomActor — tictactoe", () => {
  it("plays two Members against each other while a Spectator watches", async () => {
    const actor = makeActor();
    const alice = makeConnection("c-a", "alice");
    const bob = makeConnection("c-b", "bob");
    const watcher = makeConnection("c-w", null);

    await actor.attach(alice);
    await actor.attach(bob);
    await actor.attach(watcher);

    await actor.submit(alice, move(4));
    await actor.submit(bob, move(0));

    expect(latestBoard(alice)).toMatchObject({ mySide: "X", status: { turn: "X" } });
    expect(latestBoard(bob)).toMatchObject({ mySide: "O" });
    expect(latestBoard(watcher).board).toEqual([
      "O",
      null,
      null,
      null,
      "X",
      null,
      null,
      null,
      null,
    ]);
  });

  it("rejects an out-of-turn move back to the sender only", async () => {
    const actor = makeActor();
    const alice = makeConnection("c-a", "alice");
    const bob = makeConnection("c-b", "bob");

    await actor.attach(alice);
    await actor.attach(bob);

    await actor.submit(bob, move(0));

    const rejected = eventsOfKind(bob, "room.intent_rejected");

    expect(rejected.map((e) => rejectionPayload(e).reason)).toEqual(["not_your_turn"]);
    expect(eventsOfKind(alice, "room.intent_rejected")).toEqual([]);
  });

  it("rejects a Spectator's move", async () => {
    const actor = makeActor();
    const watcher = makeConnection("c-w", null);

    await actor.attach(watcher);
    await actor.submit(watcher, move(4));

    const rejected = eventsOfKind(watcher, "room.intent_rejected");

    expect(rejected.map((e) => rejectionPayload(e).reason)).toEqual(["spectator_cannot_act"]);
  });

  it("restores the board and players after a cold start", async () => {
    const first = makeActor();
    const alice = makeConnection("c-a", "alice");
    const bob = makeConnection("c-b", "bob");

    await first.attach(alice);
    await first.attach(bob);
    await first.submit(alice, move(4));
    await first.submit(bob, move(0));

    const revived = makeActor();
    const back = makeConnection("c-b2", "bob");

    await revived.attach(back);

    expect(latestBoard(back)).toEqual(latestBoard(bob));
  });
});
