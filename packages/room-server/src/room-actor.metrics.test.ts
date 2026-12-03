import { beforeEach, describe, expect, it } from "vitest";

import type { RoomRow } from "@projects/room-protocol/room-kind";
import type { ActorIntent } from "@projects/room-protocol/room-kind";
import { tictactoeRoomKind } from "@projects/tic-tac-toe/room";

import { makeTestMeter } from "./_metrics-test-utils";
import type { TestMeter } from "./_metrics-test-utils";
import { makeConnection, makeIdCounter } from "./_room-actor-test-utils";
import { createTestDb, seedRoom, seedUser } from "./_test-utils";
import type { TestDb } from "./_test-utils";
import { RoomActor } from "./room-actor";

let testDb: TestDb;
let telemetry: TestMeter;

const room: RoomRow = {
  id: "room-m",
  slug: "slug-m",
  kind: "tictactoe",
  name: null,
  createdBy: "alice",
  createdAt: 0,
};

beforeEach(async () => {
  testDb = await createTestDb();
  await seedUser(testDb, "alice", "Alice");
  await seedUser(testDb, "bob", "Bob");
  await seedRoom(testDb, room.id, room.slug, room.createdBy, "tictactoe");
  telemetry = makeTestMeter();
});

function makeActor(): RoomActor {
  return new RoomActor(room, tictactoeRoomKind, {
    db: testDb,
    now: () => 1000,
    nextEventId: makeIdCounter(),
    meter: telemetry.meter,
  });
}

function move(cell: number): ActorIntent {
  return { kind: "tictactoe.move", payload: { cell }, intentId: `m-${cell}` };
}

describe("RoomActor metrics", () => {
  it("counts live connections per Room kind", async () => {
    const actor = makeActor();
    const alice = makeConnection("c-a", "alice");
    const watcher = makeConnection("c-w", null);

    await actor.attach(alice);
    await actor.attach(watcher);
    await actor.detach(watcher);

    expect(await telemetry.points("room.connections")).toEqual([
      { attributes: { "room.kind": "tictactoe" }, value: 1 },
    ]);
  });

  it("counts each attach by the role it lands in", async () => {
    const actor = makeActor();

    await actor.attach(makeConnection("c-a", "alice"));
    await actor.attach(makeConnection("c-w", null));

    expect(await telemetry.points("room.joins")).toEqual(
      expect.arrayContaining([
        { attributes: { "room.kind": "tictactoe", "room.role": "member" }, value: 1 },
        { attributes: { "room.kind": "tictactoe", "room.role": "spectator" }, value: 1 },
      ]),
    );
  });

  it("counts Member intents by outcome and rejection reason", async () => {
    const actor = makeActor();
    const alice = makeConnection("c-a", "alice");
    const bob = makeConnection("c-b", "bob");

    await actor.attach(alice);
    await actor.attach(bob);
    await actor.submit(bob, move(0));
    await actor.submit(alice, move(4));

    expect(await telemetry.points("room.intents")).toEqual(
      expect.arrayContaining([
        {
          attributes: {
            "room.kind": "tictactoe",
            "room.intent.kind": "tictactoe.move",
            "room.intent.outcome": "rejected",
            "room.intent.reason": "not_your_turn",
          },
          value: 1,
        },
        {
          attributes: {
            "room.kind": "tictactoe",
            "room.intent.kind": "tictactoe.move",
            "room.intent.outcome": "accepted",
          },
          value: 1,
        },
      ]),
    );
  });

  it("counts durable events by kind, including Member lifecycle", async () => {
    const actor = makeActor();
    const alice = makeConnection("c-a", "alice");
    const bob = makeConnection("c-b", "bob");

    await actor.attach(alice);
    await actor.attach(bob);
    await actor.submit(alice, move(4));

    const points = await telemetry.points("room.events");

    const byKind = Object.fromEntries(
      points.map((p) => [p.attributes["room.event.kind"], p.value]),
    );

    expect(byKind).toEqual({ "room.member_joined": 2, "tictactoe.moved": 1 });
  });

  it("records how long each Member intent takes to handle", async () => {
    const actor = makeActor();
    const alice = makeConnection("c-a", "alice");

    await actor.attach(alice);
    await actor.submit(alice, move(4));

    const [point] = await telemetry.points("room.intent.duration");

    expect(point?.attributes).toEqual({
      "room.kind": "tictactoe",
      "room.intent.kind": "tictactoe.move",
    });
    expect(point?.value).toMatchObject({ count: 1 });
  });
});

describe("active Rooms gauge", () => {
  it("counts Rooms with anyone connected, per kind", async () => {
    const { observeActiveRooms } = await import("./room-registry");
    const busy = makeActor();

    const idle = new RoomActor({ ...room, id: "room-idle" }, tictactoeRoomKind, {
      db: testDb,
      meter: telemetry.meter,
    });

    await busy.attach(makeConnection("c-a", "alice"));
    observeActiveRooms(telemetry.meter, () => [busy, idle]);

    expect(await telemetry.points("room.active")).toEqual([
      { attributes: { "room.kind": "tictactoe" }, value: 1 },
    ]);
  });
});

describe("game metrics", () => {
  it("counts games started and finished, with outcome, moves and duration", async () => {
    let clock = 0;

    const actor = new RoomActor(room, tictactoeRoomKind, {
      db: testDb,
      now: () => clock,
      nextEventId: makeIdCounter(),
      meter: telemetry.meter,
    });

    const alice = makeConnection("c-a", "alice");
    const bob = makeConnection("c-b", "bob");

    await actor.attach(alice);
    await actor.attach(bob);

    for (const [conn, cell] of [
      [alice, 0],
      [bob, 3],
      [alice, 1],
      [bob, 4],
      [alice, 2],
    ] as const) {
      clock += 2000;
      // oxlint-disable-next-line eslint/no-await-in-loop -- each move must land before the next
      await actor.submit(conn, move(cell));
    }

    expect(await telemetry.points("room.games.started")).toEqual([
      { attributes: { "room.kind": "tictactoe" }, value: 1 },
    ]);

    expect(await telemetry.points("room.games.finished")).toEqual([
      { attributes: { "room.kind": "tictactoe", "room.game.outcome": "x_won" }, value: 1 },
    ]);

    const [duration] = await telemetry.points("room.game.duration");

    expect(duration?.value).toMatchObject({ count: 1, sum: 8 });

    const [moves] = await telemetry.points("room.game.moves");

    expect(moves?.value).toMatchObject({ count: 1, sum: 5 });
  });
});
