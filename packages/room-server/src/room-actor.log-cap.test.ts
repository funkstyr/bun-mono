import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { roomEvent } from "@projects/db/schema/room";
import type { RoomRow } from "@projects/room-protocol/room-kind";
import { gameEndedPayload, stateSnapshotPayload } from "@projects/room-protocol/royalty";
import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";
import { royaltyRoomKind } from "@projects/royalty/room";

import {
  eventsOfKind,
  makeConnection,
  makeIdCounter,
  makeIntent,
  makeManualScheduler,
} from "./_room-actor-test-utils";
import type { CapturedConnection, ManualScheduler } from "./_room-actor-test-utils";
import { createTestDb, seedRoom, seedUser } from "./_test-utils";
import type { TestDb } from "./_test-utils";
import { RoomActor } from "./room-actor";
import { registerRoomKinds, roomKindModule } from "./room-kinds";
import { EVENT_LOG_CAP } from "./room-step";

const CHAT_MESSAGES = 1000;

// Past chat's send budget (5 per 10s), so every message lands.
const BETWEEN_MESSAGES_MS = 11_000;

// A whole Game plus 1000 messages through SQLite: under a second alone, but
// past vitest's 5s default with coverage on and every package testing at once.
const LONG_TEST_MS = 30_000;

const room: RoomRow = {
  id: "room-r",
  slug: "slug-r",
  kind: "royalty",
  name: null,
  createdBy: "alice",
  createdAt: 0,
};

let testDb: TestDb;
let now = 1000;

beforeEach(async () => {
  now = 1000;
  testDb = await createTestDb();
  await seedUser(testDb, "alice", "Alice");
  await seedRoom(testDb, room.id, room.slug, "alice", "royalty");
  registerRoomKinds([royaltyRoomKind]);
});

// A Royalty Room as the app runs it: Royalty's module with chat beside it.
function makeActor(scheduler: ManualScheduler): RoomActor {
  return new RoomActor(room, roomKindModule("royalty"), {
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

async function storedLog(): Promise<Array<{ position: number; kind: string; payload: string }>> {
  return testDb
    .select({ position: roomEvent.position, kind: roomEvent.kind, payload: roomEvent.payload })
    .from(roomEvent)
    .where(eq(roomEvent.roomId, room.id))
    .orderBy(roomEvent.position);
}

describe("RoomActor — a Royalty Room's chat can't push out its Game", () => {
  it(
    "keeps every Royalty event through 1000 chat messages; a rebuilt Room shows the same Game",
    async () => {
      const scheduler = makeManualScheduler();
      const first = makeActor(scheduler);
      const host = makeConnection("c-host", "alice");
      await first.attach(host);
      await first.submit(host, { kind: "royalty.start", payload: {}, intentId: "start" });

      // Game 1 plays out between bots, then Game 2's tribute opens: the host
      // queues during Game 1 (bots deal only for a Player) and stands up once
      // seated, leaving the tribute to the bots.
      await scheduler.runNext();
      await first.submit(host, { kind: "royalty.claim_seat", payload: {}, intentId: "claim" });

      for (let i = 0; i < 1000 && eventsOfKind(host, "royalty.tribute_started").length === 0; i++) {
        // eslint-disable-next-line no-await-in-loop -- ticks are sequential by design
        await scheduler.runNext();
      }

      await first.submit(host, { kind: "royalty.release_seat", payload: {}, intentId: "release" });

      for (let i = 0; i < 1000 && eventsOfKind(host, "royalty.tribute_asked").length === 0; i++) {
        // eslint-disable-next-line no-await-in-loop -- ticks are sequential by design
        await scheduler.runNext();
      }

      const table = latestTable(host);
      const royaltyBefore = (await storedLog()).filter((row) => row.kind.startsWith("royalty."));

      expect(table).toMatchObject({ phase: "tribute", gameNumber: 1 });

      for (let i = 0; i < CHAT_MESSAGES; i++) {
        now += BETWEEN_MESSAGES_MS;
        // eslint-disable-next-line no-await-in-loop -- the log is written in order
        await first.submit(host, makeIntent(`m-${i}`, `i-${i}`));
      }

      await first.detach(host);

      const log = await storedLog();
      const chat = log.filter((row) => row.kind === "chat.message_sent");
      const ended = log.find((row) => row.kind === "royalty.game_ended");

      expect(log.filter((row) => row.kind.startsWith("royalty."))).toEqual(royaltyBefore);
      expect(chat).toHaveLength(EVENT_LOG_CAP);
      expect(JSON.parse(chat.at(-1)!.payload)).toMatchObject({ text: `m-${CHAT_MESSAGES - 1}` });
      expect(gameEndedPayload.assert(JSON.parse(ended!.payload)).session?.games).toBe(1);

      const rebuilt = makeActor(makeManualScheduler());
      const late = makeConnection("c-late", null);
      await rebuilt.attach(late);

      expect(latestTable(late)).toMatchObject({
        phase: "tribute",
        gameNumber: 1,
        titles: table.titles,
        tribute: table.tribute,
      });
    },
    LONG_TEST_MS,
  );
});
