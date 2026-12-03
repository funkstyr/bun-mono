import { beforeEach, describe, expect, it } from "vitest";

import type { RoomSignal, RoomRow } from "@projects/room-protocol/room-kind";
import { royaltyRoomKind } from "@projects/royalty/room";

import {
  eventsOfKind,
  makeConnection,
  makeIdCounter,
  makeManualScheduler,
} from "./_room-actor-test-utils";
import { createTestDb, seedRoom, seedUser } from "./_test-utils";
import type { TestDb } from "./_test-utils";
import { RoomActor } from "./room-actor";

let testDb: TestDb;

const room: RoomRow = {
  id: "room-s",
  slug: "slug-s",
  kind: "royalty",
  name: null,
  createdBy: "alice",
  createdAt: 0,
};

beforeEach(async () => {
  testDb = await createTestDb();
  await seedUser(testDb, "alice", "Alice");
  await seedRoom(testDb, room.id, room.slug, room.createdBy, "royalty");
});

describe("RoomActor — signal sink", () => {
  it("hands each signal to the sink with the Room's slug", async () => {
    const seen: Array<{ kind: string; slug: string }> = [];
    const scheduler = makeManualScheduler();

    const actor = new RoomActor(room, royaltyRoomKind, {
      db: testDb,
      now: () => 1000,
      nextEventId: makeIdCounter(),
      schedule: scheduler.schedule,
      random: () => 0.25,
      signalSink: (signal: RoomSignal, at) => seen.push({ kind: signal.kind, slug: at.slug }),
    });

    const host = makeConnection("c-host", "alice");

    await actor.attach(host);
    await actor.submit(host, { kind: "royalty.start", payload: {}, intentId: "start" });
    await scheduler.runNext();

    expect(seen).toContainEqual({ kind: "game_started", slug: "slug-s" });
  });

  it("a throwing sink never stops play", async () => {
    const scheduler = makeManualScheduler();

    const actor = new RoomActor(room, royaltyRoomKind, {
      db: testDb,
      now: () => 1000,
      nextEventId: makeIdCounter(),
      schedule: scheduler.schedule,
      random: () => 0.25,
      signalSink: () => {
        throw new Error("disk full");
      },
    });

    const host = makeConnection("c-host", "alice");

    await actor.attach(host);
    await actor.submit(host, { kind: "royalty.start", payload: {}, intentId: "start" });
    await scheduler.runNext();
    await scheduler.runNext();

    expect(eventsOfKind(host, "royalty.game_started")).toHaveLength(1);
    expect(eventsOfKind(host, "royalty.hand_played").length).toBeGreaterThan(0);
  });
});
