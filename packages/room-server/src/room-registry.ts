import type { Meter } from "@opentelemetry/api";
import { eq } from "drizzle-orm";

import { room as roomTable } from "@projects/db/schema/room";

import { royaltyBotDriver } from "./bot-driver";
import { chatReducer } from "./chat-reducer";
import { RoomActor } from "./room-actor";
import type { ActorDriver, ActorReducer, RoomActorDeps, SignalSink } from "./room-actor";
import { defaultRoomMeter } from "./room-metrics";
import { royaltyReducer } from "./royalty-reducer";
import { tictactoeReducer } from "./tictactoe-reducer";
import type { RoomKind, RoomServerDb, RoomRow } from "./types";

// What runs a Room of each kind. Chat and tic-tac-toe are purely
// Member-driven; Royalty has bots, driven while anyone is connected.
const runtimes: Record<RoomKind, { reducer: ActorReducer; driver?: ActorDriver }> = {
  chat: { reducer: chatReducer },
  royalty: { reducer: royaltyReducer, driver: royaltyBotDriver },
  tictactoe: { reducer: tictactoeReducer },
};

export type RegistryDeps = {
  db?: RoomServerDb;
  now?: () => number;
  nextEventId?: () => string;
};

export type ResolvedRoom = { actor: RoomActor; row: RoomRow };

const actors = new Map<string, RoomActor>();

let signalSink: SignalSink | undefined;

// Where every Room created from now on sends its game signals (beyond
// metrics). The app sets it once at startup, like `observeActiveRooms`.
export function setSignalSink(sink: SignalSink | undefined): void {
  signalSink = sink;
}

export async function getOrCreateActorBySlug(
  slug: string,
  deps: RegistryDeps = {},
): Promise<ResolvedRoom | null> {
  // The app's db singleton is loaded lazily so callers that inject `db`
  // (tests) never construct it or trigger its env validation.
  const dbInst = deps.db ?? (await import("@projects/db")).db;

  const rows = await dbInst.select().from(roomTable).where(eq(roomTable.slug, slug)).limit(1);
  const row = rows[0];

  if (!row) {
    return null;
  }

  const roomRow: RoomRow = {
    id: row.id,
    slug: row.slug,
    kind: row.kind,
    name: row.name,
    createdBy: row.createdBy,
    createdAt: row.createdAt.getTime(),
  };

  const cached = actors.get(roomRow.id);

  if (cached) {
    return { actor: cached, row: roomRow };
  }

  const runtime = runtimes[roomRow.kind];
  const actorDeps: RoomActorDeps = { db: dbInst };

  if (runtime.driver !== undefined) {
    actorDeps.driver = runtime.driver;
  }

  if (signalSink !== undefined) {
    actorDeps.signalSink = signalSink;
  }

  if (deps.now !== undefined) {
    actorDeps.now = deps.now;
  }

  if (deps.nextEventId !== undefined) {
    actorDeps.nextEventId = deps.nextEventId;
  }

  const actor = new RoomActor(roomRow, runtime.reducer, actorDeps);
  actors.set(roomRow.id, actor);

  return { actor, row: roomRow };
}

export function resetRegistryForTests(): void {
  actors.clear();
}

export function iterateActors(): Iterable<RoomActor> {
  return actors.values();
}

// Reports how many Rooms of each kind have anyone connected, each time the
// metrics are collected. Call once at startup.
export function observeActiveRooms(
  meter: Meter = defaultRoomMeter(),
  actorsNow: () => Iterable<RoomActor> = iterateActors,
): void {
  const gauge = meter.createObservableGauge("room.active", {
    description: "Rooms with at least one open connection",
    unit: "{room}",
  });

  gauge.addCallback((result) => {
    const activeByKind = new Map<string, number>();

    for (const actor of actorsNow()) {
      if (actor.connectionCount > 0) {
        activeByKind.set(actor.kind, (activeByKind.get(actor.kind) ?? 0) + 1);
      }
    }

    for (const [kind, count] of activeByKind) {
      result.observe(count, { "room.kind": kind });
    }
  });
}
