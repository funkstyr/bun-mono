import { type } from "arktype";

import { messageSentPayload } from "@projects/room-protocol/chat";
import type { EventEnvelope } from "@projects/room-protocol/envelope";
import type { RoomRow } from "@projects/room-protocol/room-kind";
import { intentRejectedPayload, roomSnapshotPayload } from "@projects/room-protocol/system";
import type { IntentRejectedPayload, RoomSnapshotPayload } from "@projects/room-protocol/system";

import { createTestDb, seedRoom, seedUser } from "./_test-utils";
import type { TestDb } from "./_test-utils";
import type { ChatIntent } from "./chat-reducer";
import type { ScheduleFn } from "./driver-loop";
import type { AuthRevalidator, Connection } from "./types";

export type CapturedConnection = Connection & { events: Array<EventEnvelope>; closed: boolean };

export function makeConnection(
  connectionId: string,
  userId: string | null,
  revalidateAuth?: AuthRevalidator,
): CapturedConnection {
  const events: Array<EventEnvelope> = [];

  const conn: CapturedConnection = {
    connectionId,
    userId,
    events,
    closed: false,
    send: (ev) => {
      events.push(ev);
    },
    close: () => {
      conn.closed = true;
    },
    revalidateAuth,
  };

  return conn;
}

export function makeRoom(): RoomRow {
  return {
    id: "room-1",
    slug: "slug-1",
    kind: "chat",
    name: null,
    createdBy: "alice",
    createdAt: 0,
  };
}

export function makeIntent(text: string, intentId: string): ChatIntent {
  return {
    kind: "chat.send_message",
    payload: { text },
    intentId,
  };
}

export function makeTypingIntent(intentId: string): ChatIntent {
  return {
    kind: "chat.typing_ping",
    payload: {},
    intentId,
  };
}

export function makeIdCounter(): () => string {
  let n = 0;

  return () => `id-${++n}`;
}

export function lastEvent(conn: CapturedConnection): EventEnvelope | undefined {
  return conn.events.at(-1);
}

export function eventsOfKind(conn: CapturedConnection, kind: string): Array<EventEnvelope> {
  return conn.events.filter((e) => e.kind === kind);
}

// Payload readers validate against the protocol schema (throwing on a
// mismatch), so a test that reads the wrong event kind fails loudly instead
// of asserting on a mis-typed value.
export function snapshotPayload(ev: EventEnvelope): RoomSnapshotPayload {
  return roomSnapshotPayload.assert(ev.payload);
}

export function rejectionPayload(ev: EventEnvelope): IntentRejectedPayload {
  return intentRejectedPayload.assert(ev.payload);
}

const userIdPayload = type({ userId: "string" });

export function messageText(ev: EventEnvelope): string {
  return messageSentPayload.assert(ev.payload).text;
}

export function userIdOf(ev: EventEnvelope): string {
  return userIdPayload.assert(ev.payload).userId;
}

export async function setupRoomTest(): Promise<{ testDb: TestDb; room: RoomRow }> {
  const testDb = await createTestDb();
  await seedUser(testDb, "alice", "Alice");
  await seedUser(testDb, "bob", "Bob");
  await seedUser(testDb, "carol", "Carol");
  const room = makeRoom();
  await seedRoom(testDb, room.id, room.slug, room.createdBy);

  return { testDb, room };
}

type ManualTimer = { run: () => Promise<void>; delayMs: number; live: boolean };

export type ManualScheduler = {
  schedule: ScheduleFn;
  // Delays of timers still waiting to fire, oldest first.
  pendingDelays: () => Array<number>;
  // Fires the oldest live timer and waits for its work; false if none.
  runNext: () => Promise<boolean>;
};

// Stands in for setTimeout so actor tests fire the Room's driver ticks one at
// a time, deterministically, with no real waiting.
export function makeManualScheduler(): ManualScheduler {
  const timers: Array<ManualTimer> = [];

  const live = (): Array<ManualTimer> => timers.filter((t) => t.live);

  return {
    schedule: (run, delayMs) => {
      const timer: ManualTimer = { run, delayMs, live: true };
      timers.push(timer);

      return () => {
        timer.live = false;
      };
    },
    pendingDelays: () => live().map((t) => t.delayMs),
    runNext: async () => {
      const timer = live()[0];

      if (timer === undefined) {
        return false;
      }

      timer.live = false;
      await timer.run();

      return true;
    },
  };
}
