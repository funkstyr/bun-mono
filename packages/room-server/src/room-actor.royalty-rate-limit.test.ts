import { beforeEach, describe, expect, it } from "vitest";

import {
  ROYALTY_GAME_ACTION_RATE_LIMIT_COUNT,
  ROYALTY_TRIBUTE_RATE_LIMIT_COUNT,
} from "@projects/room-protocol/limits";
import type { ActorIntent, RoomRow } from "@projects/room-protocol/room-kind";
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

// The Room as the Bun server runs it: Royalty plus chat. The clock stands
// still, so every intent lands in one rate-limit window.
async function aliceInRoom(): Promise<{
  actor: RoomActor;
  alice: CapturedConnection;
  runTicks: (count: number) => Promise<void>;
}> {
  const scheduler = makeManualScheduler();

  const actor = new RoomActor(room, roomKindModule("royalty"), {
    db: testDb,
    now: () => 1000,
    nextEventId: makeIdCounter(),
    schedule: scheduler.schedule,
    random: () => 0.25,
  });

  const alice = makeConnection("c-alice", "alice");
  await actor.attach(alice);

  const runTicks = async (count: number): Promise<void> => {
    for (let i = 0; i < count; i++) {
      // eslint-disable-next-line no-await-in-loop -- ticks are sequential by design
      await scheduler.runNext();
    }
  };

  return { actor, alice, runTicks };
}

async function sendAll(
  actor: RoomActor,
  conn: CapturedConnection,
  intents: ReadonlyArray<ActorIntent>,
): Promise<void> {
  for (const intent of intents) {
    // eslint-disable-next-line no-await-in-loop -- intents arrive in order
    await actor.submit(conn, intent);
  }
}

function rejections(conn: CapturedConnection): Array<string> {
  return eventsOfKind(conn, "room.intent_rejected").map((e) => rejectionPayload(e).reason);
}

function claimAndRelease(count: number): Array<ActorIntent> {
  return Array.from({ length: count }, (_, i) => ({
    kind: i % 2 === 0 ? "royalty.claim_seat" : "royalty.release_seat",
    payload: {},
    intentId: `seat-${i}`,
  }));
}

describe("RoomActor — Royalty send budgets", () => {
  it("refuses a runaway Player's game action past the budget with rate_limit_game_action", async () => {
    const { actor, alice } = await aliceInRoom();

    await sendAll(actor, alice, claimAndRelease(ROYALTY_GAME_ACTION_RATE_LIMIT_COUNT + 1));

    expect(rejections(alice)).toEqual(["rate_limit_game_action"]);
    expect(eventsOfKind(alice, "royalty.seat_changed")).toHaveLength(
      ROYALTY_GAME_ACTION_RATE_LIMIT_COUNT,
    );
  });

  it("refuses tribute asks past their own budget with rate_limit_tribute", async () => {
    const { actor, alice } = await aliceInRoom();

    const asks: Array<ActorIntent> = Array.from(
      { length: ROYALTY_TRIBUTE_RATE_LIMIT_COUNT + 1 },
      (_, i) => ({
        kind: "royalty.tribute_ask",
        payload: { card: { rank: 2, suit: "H" } },
        intentId: `ask-${i}`,
      }),
    );

    await sendAll(actor, alice, asks);

    expect(rejections(alice).at(-1)).toBe("rate_limit_tribute");
    expect(rejections(alice).filter((r) => r === "rate_limit_tribute")).toHaveLength(1);
  });

  it("never counts the bots' ticks: a whole Game of them at one instant goes through", async () => {
    const { actor, alice, runTicks } = await aliceInRoom();

    await actor.submit(alice, { kind: "royalty.start", payload: {}, intentId: "start" });
    await runTicks(200);

    expect(eventsOfKind(alice, "royalty.hand_played").length).toBeGreaterThan(
      ROYALTY_GAME_ACTION_RATE_LIMIT_COUNT,
    );
    expect(rejections(alice)).toEqual([]);
  });

  it("keeps chat's own send budget beside the game's", async () => {
    const { actor, alice } = await aliceInRoom();

    await sendAll(actor, alice, claimAndRelease(ROYALTY_GAME_ACTION_RATE_LIMIT_COUNT + 1));
    await actor.submit(alice, makeIntent("still here", "say-1"));

    expect(eventsOfKind(alice, "chat.message_sent")).toHaveLength(1);
    expect(rejections(alice)).toEqual(["rate_limit_game_action"]);
  });
});
