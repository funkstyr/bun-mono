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
  messageText,
  setupRoomTest,
  snapshotPayload,
} from "./_room-actor-test-utils";
import type { CapturedConnection, ManualScheduler } from "./_room-actor-test-utils";
import { createTestDb, seedRoom, seedUser } from "./_test-utils";
import type { TestDb } from "./_test-utils";
import { chatRoomKind } from "./chat-kind";
import { RoomActor } from "./room-actor";
import { registerRoomKinds, roomKindModule } from "./room-kinds";

const CHAT_MESSAGES = 150;

// Past chat's send budget (5 per 10s), so every message lands.
const BETWEEN_MESSAGES_MS = 11_000;

// A whole bot Game through SQLite, slow under coverage with every package
// testing at once.
const LONG_TEST_MS = 30_000;

let now = 1000;

function makeActor(room: RoomRow, db: TestDb, scheduler: ManualScheduler): RoomActor {
  return new RoomActor(room, roomKindModule(room.kind), {
    db,
    now: () => now,
    nextEventId: makeIdCounter(),
    schedule: scheduler.schedule,
    random: () => 0.25,
  });
}

async function sendMessages(actor: RoomActor, from: CapturedConnection): Promise<void> {
  for (let i = 0; i < CHAT_MESSAGES; i++) {
    now += BETWEEN_MESSAGES_MS;
    // eslint-disable-next-line no-await-in-loop -- the log is written in order
    await actor.submit(from, makeIntent(`m-${i}`, `i-${i}`));
  }
}

// The chat texts in the newcomer's Room snapshot.
function snapshotChat(conn: CapturedConnection): Array<string> {
  const snapshot = eventsOfKind(conn, "room.snapshot").at(-1);

  if (snapshot === undefined) {
    throw new Error("no room.snapshot received");
  }

  return snapshotPayload(snapshot)
    .recentEvents.filter((ev) => ev.kind === "chat.message_sent")
    .map((ev) => messageText(ev));
}

const lastHundred = Array.from({ length: 100 }, (_, i) => `m-${CHAT_MESSAGES - 100 + i}`);

beforeEach(() => {
  now = 1000;
  registerRoomKinds([royaltyRoomKind, chatRoomKind]);
});

describe("RoomActor — a late joiner's recent events", () => {
  it(
    "carries a Royalty Room's last 100 chat messages after a whole Game since, and the same Table",
    async () => {
      const db = await createTestDb();

      const room: RoomRow = {
        id: "room-r",
        slug: "slug-r",
        kind: "royalty",
        name: null,
        createdBy: "alice",
        createdAt: 0,
      };

      await seedUser(db, "alice", "Alice");
      await seedRoom(db, room.id, room.slug, "alice", "royalty");

      const scheduler = makeManualScheduler();
      const actor = makeActor(room, db, scheduler);
      const host = makeConnection("c-host", "alice");

      await actor.attach(host);
      await sendMessages(actor, host);
      await actor.submit(host, { kind: "royalty.start", payload: {}, intentId: "start" });

      for (let i = 0; i < 2000 && eventsOfKind(host, "royalty.game_ended").length === 0; i++) {
        // eslint-disable-next-line no-await-in-loop -- ticks are sequential by design
        await scheduler.runNext();
      }

      const durableGame = host.events.filter((ev) => ev.durable && ev.kind.startsWith("royalty."));

      // Enough Game that a window of the last 100 events of any kind would
      // keep only a third of the chat.
      expect(durableGame.length).toBeGreaterThan(60);

      const late = makeConnection("c-late", null);

      await actor.attach(late);

      expect(snapshotChat(late)).toEqual(lastHundred);

      const table = stateSnapshotPayload.assert(
        eventsOfKind(host, "royalty.state_snapshot").at(-1)?.payload,
      );

      const lateTable = stateSnapshotPayload.assert(
        eventsOfKind(late, "royalty.state_snapshot").at(-1)?.payload,
      );

      // The same Table, seen by someone who isn't the host.
      expect(lateTable).toEqual({ ...table, host: false });

      // And from the stored log, once the Room is rebuilt.
      await actor.detach(host);
      await actor.detach(late);

      const rebuilt = makeActor(room, db, makeManualScheduler());
      const back = makeConnection("c-back", null);

      await rebuilt.attach(back);

      expect(snapshotChat(back)).toEqual(lastHundred);
    },
    LONG_TEST_MS,
  );

  it("carries a Chat Room's last 100 messages, as before", async () => {
    const { testDb, room } = await setupRoomTest();
    const actor = makeActor(room, testDb, makeManualScheduler());
    const alice = makeConnection("c-alice", "alice");

    await actor.attach(alice);
    await sendMessages(actor, alice);

    const late = makeConnection("c-late", "bob");

    await actor.attach(late);

    expect(snapshotChat(late)).toEqual(lastHundred);
  });
});
