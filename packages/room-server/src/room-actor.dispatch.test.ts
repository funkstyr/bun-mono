import { beforeEach, describe, expect, it } from "vitest";

import { SEND_RATE_LIMIT_COUNT } from "@projects/room-protocol/limits";
import type { ActorIntent, RoomRow } from "@projects/room-protocol/room-kind";
import { stateSnapshotPayload } from "@projects/room-protocol/royalty";
import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";
import { enumerateLegalPlays } from "@projects/royalty/engine";
import type { Card } from "@projects/royalty/engine";
import { royaltyRoomKind } from "@projects/royalty/room";

import {
  eventsOfKind,
  makeConnection,
  makeIdCounter,
  makeIntent,
  makeManualScheduler,
  makeTypingIntent,
  messageText,
  rejectionPayload,
  snapshotPayload,
  userIdOf,
} from "./_room-actor-test-utils";
import type { CapturedConnection, ManualScheduler } from "./_room-actor-test-utils";
import { createTestDb, seedRoom, seedUser } from "./_test-utils";
import type { TestDb } from "./_test-utils";
import { RoomActor } from "./room-actor";
import { registerRoomKinds, roomKindModule } from "./room-kinds";

let testDb: TestDb;
let now = 1000;

const royaltyRoom: RoomRow = {
  id: "room-r",
  slug: "slug-r",
  kind: "royalty",
  name: null,
  createdBy: "alice",
  createdAt: 0,
};

const chatRoom: RoomRow = { ...royaltyRoom, id: "room-c", slug: "slug-c", kind: "chat" };

beforeEach(async () => {
  now = 1000;
  testDb = await createTestDb();
  await seedUser(testDb, "alice", "Alice");
  await seedUser(testDb, "bob", "Bob");
  await seedRoom(testDb, royaltyRoom.id, royaltyRoom.slug, "alice", "royalty");
  await seedRoom(testDb, chatRoom.id, chatRoom.slug, "alice");
  registerRoomKinds([royaltyRoomKind]);
});

// The module the app's registry hands a Room of `room.kind`, as in production.
function makeActor(room: RoomRow, scheduler = makeManualScheduler()): RoomActor {
  return new RoomActor(room, roomKindModule(room.kind), {
    db: testDb,
    now: () => now,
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

const claim: ActorIntent = { kind: "royalty.claim_seat", payload: {}, intentId: "claim" };

const start: ActorIntent = { kind: "royalty.start", payload: {}, intentId: "start" };

function playHand(cards: ReadonlyArray<Card>, intentId: string): ActorIntent {
  return { kind: "royalty.play_hand", payload: { cards: [...cards] }, intentId };
}

// Alice takes a Seat and starts the Room; the first tick deals.
async function dealWithAliceSeated(
  actor: RoomActor,
  scheduler: ManualScheduler,
): Promise<CapturedConnection> {
  const alice = makeConnection("c-alice", "alice");

  await actor.attach(alice);
  await actor.submit(alice, claim);
  await actor.submit(alice, start);
  await scheduler.runNext();

  return alice;
}

// Lets the bots play until it is Alice's turn, then plays her first legal
// Hand (passing while she has none).
async function alicePlaysAHand(
  actor: RoomActor,
  scheduler: ManualScheduler,
  alice: CapturedConnection,
): Promise<void> {
  for (let i = 0; i < 200; i++) {
    const table = latestTable(alice);

    if (table.phase === "playing" && table.turn === table.mySeat && table.myHand !== null) {
      const [hand] = enumerateLegalPlays(table.myHand, table.top);

      if (hand !== undefined) {
        // eslint-disable-next-line no-await-in-loop -- one move, then stop
        await actor.submit(alice, playHand(hand.cards, "play"));

        return;
      }

      // eslint-disable-next-line no-await-in-loop -- moves are sequential by design
      await actor.submit(alice, { kind: "royalty.pass", payload: {}, intentId: `pass-${i}` });
    } else {
      // eslint-disable-next-line no-await-in-loop -- ticks are sequential by design
      await scheduler.runNext();
    }
  }

  throw new Error("Alice never got a turn");
}

describe("RoomActor — chat inside a Royalty Room", () => {
  it("takes chat.* and royalty.* intents over the same connection, mid-Game", async () => {
    const scheduler = makeManualScheduler();
    const actor = makeActor(royaltyRoom, scheduler);
    const alice = await dealWithAliceSeated(actor, scheduler);

    await actor.submit(alice, makeIntent("good luck", "say-1"));
    await alicePlaysAHand(actor, scheduler, alice);
    await actor.submit(alice, makeIntent("gg", "say-2"));

    expect(eventsOfKind(alice, "chat.message_sent").map(messageText)).toEqual(["good luck", "gg"]);
    expect(
      eventsOfKind(alice, "royalty.hand_played").filter((e) => e.from === "alice"),
    ).toHaveLength(1);
    expect(eventsOfKind(alice, "room.intent_rejected")).toEqual([]);
    expect(latestTable(alice).phase).toBe("playing");
  });

  it("broadcasts a chat message to every connection, Spectators included", async () => {
    const actor = makeActor(royaltyRoom);
    const alice = makeConnection("c-alice", "alice");
    const bob = makeConnection("c-bob", "bob");
    const anon = makeConnection("c-anon", null);

    await actor.attach(alice);
    await actor.attach(bob);
    await actor.attach(anon);
    await actor.submit(alice, makeIntent("hello table", "say"));

    for (const conn of [alice, bob, anon]) {
      expect(eventsOfKind(conn, "chat.message_sent").map(messageText)).toEqual(["hello table"]);
    }
  });

  it("refuses chat from an anonymous Spectator", async () => {
    const actor = makeActor(royaltyRoom);
    const anon = makeConnection("c-anon", null);

    await actor.attach(anon);
    await actor.submit(anon, makeIntent("hi", "say"));

    const [rejection] = eventsOfKind(anon, "room.intent_rejected");

    expect(rejection && rejectionPayload(rejection).reason).toBe("spectator_cannot_act");
  });

  it("shows typing to the other Members, not Spectators, debounced like chat", async () => {
    const actor = makeActor(royaltyRoom);
    const alice = makeConnection("c-alice", "alice");
    const bob = makeConnection("c-bob", "bob");
    const anon = makeConnection("c-anon", null);

    await actor.attach(alice);
    await actor.attach(bob);
    await actor.attach(anon);
    await actor.submit(alice, makeTypingIntent("t-1"));
    await actor.submit(alice, makeTypingIntent("t-2"));

    expect(eventsOfKind(bob, "chat.typing").map(userIdOf)).toEqual(["alice"]);
    expect(eventsOfKind(anon, "chat.typing")).toEqual([]);
  });

  it("applies chat's send budget to each Member", async () => {
    const actor = makeActor(royaltyRoom);
    const alice = makeConnection("c-alice", "alice");

    await actor.attach(alice);

    for (let i = 0; i <= SEND_RATE_LIMIT_COUNT; i++) {
      // eslint-disable-next-line no-await-in-loop -- sends are sequential by design
      await actor.submit(alice, makeIntent(`m${i}`, `say-${i}`));
    }

    const [rejection] = eventsOfKind(alice, "room.intent_rejected");

    expect(eventsOfKind(alice, "chat.message_sent")).toHaveLength(SEND_RATE_LIMIT_COUNT);
    expect(rejection && rejectionPayload(rejection).reason).toBe("rate_limit_send_message");
  });

  it("a fresh actor rehydrates both the chat and the Game", async () => {
    const scheduler = makeManualScheduler();
    const actor = makeActor(royaltyRoom, scheduler);
    const alice = await dealWithAliceSeated(actor, scheduler);

    await actor.submit(alice, makeIntent("still here", "say"));

    const later = makeActor(royaltyRoom);
    const bob = makeConnection("c-bob", "bob");

    await later.attach(bob);

    const [snapshot] = eventsOfKind(bob, "room.snapshot");
    const recent = snapshot === undefined ? [] : snapshotPayload(snapshot).recentEvents;

    expect(recent.filter((e) => e.kind === "chat.message_sent").map(messageText)).toEqual([
      "still here",
    ]);
    expect(latestTable(bob)).toMatchObject({ phase: "playing", gameNumber: 1 });
  });
});

describe("RoomActor — a Chat Room", () => {
  it("refuses a stray royalty.* intent as unknown_intent_kind", async () => {
    const actor = makeActor(chatRoom);
    const alice = makeConnection("c-alice", "alice");

    await actor.attach(alice);
    await actor.submit(alice, playHand([], "stray"));

    const [rejection] = eventsOfKind(alice, "room.intent_rejected");

    expect(rejection && rejectionPayload(rejection)).toEqual({
      intentId: "stray",
      reason: "unknown_intent_kind",
    });
  });

  it("still takes chat", async () => {
    const actor = makeActor(chatRoom);
    const alice = makeConnection("c-alice", "alice");

    await actor.attach(alice);
    await actor.submit(alice, makeIntent("hi", "say"));

    expect(eventsOfKind(alice, "chat.message_sent").map(messageText)).toEqual(["hi"]);
  });
});
