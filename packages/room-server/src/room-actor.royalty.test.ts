import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { roomEvent } from "@projects/db/schema/room";
import { VACATE_GRACE_MS } from "@projects/room-protocol/limits";
import type { RoomRow } from "@projects/room-protocol/room-kind";
import { stateSnapshotPayload } from "@projects/room-protocol/royalty";
import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";
import {
  ROOM_BETWEEN_GAMES_MS,
  BOT_ASK_MS,
  BOT_PASS_MS,
  BOT_PLAY_MS,
} from "@projects/royalty/engine";
import { royaltyRoomKind } from "@projects/royalty/room";

import {
  eventsOfKind,
  makeConnection,
  makeIdCounter,
  makeManualScheduler,
  rejectionPayload,
  snapshotPayload,
} from "./_room-actor-test-utils";
import type { CapturedConnection, ManualScheduler } from "./_room-actor-test-utils";
import { createTestDb, seedRoom, seedUser } from "./_test-utils";
import type { TestDb } from "./_test-utils";
import { RoomActor } from "./room-actor";

let testDb: TestDb;
let room: RoomRow;

beforeEach(async () => {
  testDb = await createTestDb();
  await seedUser(testDb, "alice", "Alice");
  room = {
    id: "room-r",
    slug: "slug-r",
    kind: "royalty",
    name: null,
    createdBy: "alice",
    createdAt: 0,
  };
  await seedRoom(testDb, room.id, room.slug, room.createdBy, "royalty");
});

function makeActor(scheduler: ManualScheduler): RoomActor {
  return new RoomActor(room, royaltyRoomKind, {
    db: testDb,
    now: () => 1000,
    nextEventId: makeIdCounter(),
    schedule: scheduler.schedule,
    random: () => 0.25,
  });
}

function latestTable(conn: CapturedConnection): StateSnapshotPayload {
  const last = eventsOfKind(conn, "royalty.state_snapshot").at(-1);

  if (last === undefined) {
    throw new Error("no state_snapshot received");
  }

  return stateSnapshotPayload.assert(last.payload);
}

// Alice (a Member) connects and starts the Room, closing its lobby.
async function startRoom(actor: RoomActor): Promise<CapturedConnection> {
  const host = makeConnection("c-host", "alice");
  await actor.attach(host);
  await actor.submit(host, { kind: "royalty.start", payload: {}, intentId: "start" });

  return host;
}

const CLAIM = { kind: "royalty.claim_seat", payload: {}, intentId: "claim" } as const;
const RELEASE = { kind: "royalty.release_seat", payload: {}, intentId: "release" } as const;

// Bots deal the next Game only for a Player seated or queued, so the host
// queues during Game 1 (seated at Game 2's deal) and stands up once Game 2's
// tribute opens, leaving the bots to play on.
async function queueForGameTwo(
  scheduler: ManualScheduler,
  actor: RoomActor,
  host: CapturedConnection,
) {
  await scheduler.runNext();
  await actor.submit(host, CLAIM);
}

async function runTicks(scheduler: ManualScheduler, count: number): Promise<void> {
  for (let i = 0; i < count; i++) {
    // eslint-disable-next-line no-await-in-loop -- ticks are sequential by design
    await scheduler.runNext();
  }
}

async function runUntil(
  scheduler: ManualScheduler,
  conn: CapturedConnection,
  done: (conn: CapturedConnection) => boolean,
): Promise<void> {
  for (let i = 0; i < 1000 && !done(conn); i++) {
    // eslint-disable-next-line no-await-in-loop -- ticks are sequential by design
    await scheduler.runNext();
  }
}

describe("RoomActor — Royalty Room", () => {
  it("a Spectator's first connect gets the Room snapshot and a waiting Table; the lobby deals nothing", async () => {
    const scheduler = makeManualScheduler();
    const actor = makeActor(scheduler);
    const anon = makeConnection("c-anon", null);

    await actor.attach(anon);

    expect(anon.events.map((e) => e.kind)).toEqual(["room.snapshot", "royalty.state_snapshot"]);
    expect(snapshotPayload(anon.events[0]!).yourRole).toBe("spectator");
    expect(latestTable(anon)).toMatchObject({ phase: "waiting", gameNumber: 0 });
    expect(latestTable(anon).seats.map((s) => s.occupant.kind)).toEqual([
      "bot",
      "bot",
      "bot",
      "bot",
    ]);
    expect(scheduler.pendingDelays()).toEqual([]);
  });

  it("starting the Room queues the first deal", async () => {
    const scheduler = makeManualScheduler();
    const actor = makeActor(scheduler);

    const host = await startRoom(actor);

    expect(eventsOfKind(host, "royalty.started")).toHaveLength(1);
    expect(scheduler.pendingDelays()).toEqual([0]);
  });

  it("the first tick starts a Game: game_started goes out without its seed, the log keeps it", async () => {
    const scheduler = makeManualScheduler();
    const actor = makeActor(scheduler);
    const anon = makeConnection("c-anon", null);
    await actor.attach(anon);
    await startRoom(actor);

    await scheduler.runNext();

    const started = eventsOfKind(anon, "royalty.game_started");
    expect(started).toHaveLength(1);
    expect(started[0]!.payload).toEqual({ gameNumber: 1, opener: expect.any(Number) });
    expect(latestTable(anon)).toMatchObject({ phase: "playing", gameNumber: 1, myHand: null });
    expect(latestTable(anon).seats.map((s) => s.cardCount)).toEqual([13, 13, 13, 13]);

    const rows = await testDb.select().from(roomEvent).where(eq(roomEvent.roomId, room.id));
    const startedRow = rows.find((r) => r.kind === "royalty.game_started");
    expect(rows.map((r) => r.kind)).toContain("royalty.started");
    expect(JSON.parse(startedRow!.payload)).toHaveProperty("seed");
  });

  it("bots then play at solo pace, each move broadcast with a fresh Table", async () => {
    const scheduler = makeManualScheduler();
    const actor = makeActor(scheduler);
    const anon = makeConnection("c-anon", null);
    await actor.attach(anon);
    await startRoom(actor);
    await scheduler.runNext();

    expect([BOT_PLAY_MS, BOT_PASS_MS]).toContain(scheduler.pendingDelays()[0]);

    await runTicks(scheduler, 6);

    const moves = anon.events.filter(
      (e) => e.kind === "royalty.hand_played" || e.kind === "royalty.passed",
    );

    expect(moves).toHaveLength(6);
    expect(latestTable(anon).log).toHaveLength(6);
    expect(scheduler.pendingDelays()).toHaveLength(1);
  });

  it("ends a Game with game_ended, opens the tribute after ROOM_BETWEEN_GAMES_MS, then deals Game 2", async () => {
    const scheduler = makeManualScheduler();
    const actor = makeActor(scheduler);
    const anon = makeConnection("c-anon", null);
    await actor.attach(anon);
    const host = await startRoom(actor);
    await queueForGameTwo(scheduler, actor, host);

    await runUntil(scheduler, anon, (c) => eventsOfKind(c, "royalty.game_ended").length > 0);

    expect(latestTable(anon)).toMatchObject({ phase: "between_games", gameNumber: 1 });
    expect(latestTable(anon).titles).not.toBeNull();
    expect(scheduler.pendingDelays()).toEqual([ROOM_BETWEEN_GAMES_MS]);

    await scheduler.runNext();
    await actor.submit(host, RELEASE);

    expect(latestTable(anon)).toMatchObject({ phase: "tribute", tribute: { role: "king" } });
    expect(scheduler.pendingDelays()).toEqual([BOT_ASK_MS]);

    await runUntil(scheduler, anon, (c) => latestTable(c).phase === "playing");

    expect(latestTable(anon)).toMatchObject({ phase: "playing", gameNumber: 2 });
    expect(eventsOfKind(anon, "royalty.tribute_asked").length).toBeGreaterThan(0);
  });

  it("a fresh actor rehydrates a tribute in progress, attempts and all, and the tribute resumes", async () => {
    const firstScheduler = makeManualScheduler();
    const first = makeActor(firstScheduler);
    const anon = makeConnection("c-anon", null);
    await first.attach(anon);
    const host = await startRoom(first);
    await queueForGameTwo(firstScheduler, first, host);

    await runUntil(
      firstScheduler,
      anon,
      (c) => eventsOfKind(c, "royalty.tribute_started").length > 0,
    );
    await first.submit(host, RELEASE);

    await runUntil(
      firstScheduler,
      anon,
      (c) => eventsOfKind(c, "royalty.tribute_asked").length >= 2,
    );

    const before = latestTable(anon);
    await first.detach(anon);
    await first.detach(host);

    expect(before.tribute?.previousAttempts.length).toBeGreaterThanOrEqual(1);

    const secondScheduler = makeManualScheduler();
    const second = makeActor(secondScheduler);
    const back = makeConnection("c-back", null);
    await second.attach(back);

    expect(latestTable(back)).toEqual(before);

    const recent = snapshotPayload(back.events[0]!).recentEvents;

    expect(recent.find((e) => e.kind === "royalty.tribute_started")?.payload).toEqual({
      gameNumber: 2,
    });

    await runUntil(secondScheduler, back, (c) => latestTable(c).phase === "playing");

    expect(latestTable(back)).toMatchObject({ phase: "playing", gameNumber: 2 });
  });

  it("rejects a bot_tick sent by a connection", async () => {
    const scheduler = makeManualScheduler();
    const actor = makeActor(scheduler);
    const alice = makeConnection("c-alice", "alice");
    await actor.attach(alice);

    await actor.submit(alice, {
      kind: "royalty.bot_tick",
      payload: { action: "deal", seed: 1 },
      intentId: "forged",
    });

    const rejection = eventsOfKind(alice, "room.intent_rejected").at(-1)!;
    expect(rejectionPayload(rejection)).toEqual({
      intentId: "forged",
      reason: "system_only_intent",
    });
    expect(latestTable(alice).gameNumber).toBe(0);
  });

  it("pauses the bots while nobody is connected and resumes on the next connect", async () => {
    const scheduler = makeManualScheduler();
    const actor = makeActor(scheduler);
    const anon = makeConnection("c-anon", null);
    await actor.attach(anon);
    const host = await startRoom(actor);
    await runTicks(scheduler, 3);

    await actor.detach(anon);
    await actor.detach(host);

    // The host's disconnect grace is pending too; only bot ticks pause.
    const botTicks = () => scheduler.pendingDelays().filter((d) => d !== VACATE_GRACE_MS);

    expect(botTicks()).toEqual([]);

    const back = makeConnection("c-back", null);
    await actor.attach(back);

    expect(botTicks()).toHaveLength(1);
    expect(latestTable(back).log).toHaveLength(2);
  });

  it("a fresh actor rehydrates the in-progress Game from durable events and play resumes", async () => {
    const firstScheduler = makeManualScheduler();
    const first = makeActor(firstScheduler);
    const anon = makeConnection("c-anon", null);
    await first.attach(anon);
    const host = await startRoom(first);
    await runTicks(firstScheduler, 9);
    const before = latestTable(anon);
    await first.detach(anon);
    await first.detach(host);

    const secondScheduler = makeManualScheduler();
    const second = makeActor(secondScheduler);
    const back = makeConnection("c-back", null);
    await second.attach(back);

    expect(latestTable(back)).toEqual(before);

    await secondScheduler.runNext();

    expect(latestTable(back).log).toHaveLength(before.log.length + 1);
  });

  it("the Room snapshot's recent events never carry a deal seed", async () => {
    const scheduler = makeManualScheduler();
    const actor = makeActor(scheduler);
    await actor.attach(makeConnection("c-1", null));
    await startRoom(actor);
    await scheduler.runNext();

    const late = makeConnection("c-2", null);
    await actor.attach(late);

    const recent = snapshotPayload(late.events[0]!).recentEvents;
    const started = recent.find((e) => e.kind === "royalty.game_started");
    expect(started?.payload).toEqual({ gameNumber: 1, opener: expect.any(Number) });
  });
});

describe("RoomActor — a Royalty Room's queue of signed-in Players", () => {
  const claim = { kind: "royalty.claim_seat", payload: {}, intentId: "claim" } as const;

  // Signs in `ids`, attaches each and has them claim, in order.
  async function seatAll(actor: RoomActor, ids: ReadonlyArray<string>) {
    const conns: Array<CapturedConnection> = [];

    for (const id of ids) {
      // eslint-disable-next-line no-await-in-loop -- Players arrive one at a time
      await seedUser(testDb, id, id);

      const conn = makeConnection(`c-${id}`, id);
      // eslint-disable-next-line no-await-in-loop -- Players arrive one at a time
      await actor.attach(conn);
      // eslint-disable-next-line no-await-in-loop -- Players arrive one at a time
      await actor.submit(conn, claim);
      conns.push(conn);
    }

    return conns;
  }

  it("a fifth signed-in User joins as a Member and queues behind a full table", async () => {
    const actor = makeActor(makeManualScheduler());
    const [, , , , eve] = await seatAll(actor, ["bob", "cat", "dan", "fay", "eve"]);

    expect(snapshotPayload(eventsOfKind(eve!, "room.snapshot")[0]!).yourRole).toBe("member");
    expect(latestTable(eve!)).toMatchObject({ mySeat: null, queued: true, queuePosition: 1 });
  });

  it("admits 12 Members, enough for a full table and a full queue, then makes a Spectator", async () => {
    const actor = makeActor(makeManualScheduler());
    const ids = Array.from({ length: 12 }, (_, n) => `p${n}`);
    const conns = await seatAll(actor, ids);

    expect(latestTable(conns.at(-1)!).queuePosition).toBe(8);

    await seedUser(testDb, "late", "Late");
    const late = makeConnection("c-late", "late");
    await actor.attach(late);

    expect(snapshotPayload(eventsOfKind(late, "room.snapshot")[0]!).yourRole).toBe("spectator");
  });
});
