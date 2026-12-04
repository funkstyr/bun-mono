import type { Meter } from "@opentelemetry/api";
import { eq } from "drizzle-orm";

import { room as roomTable } from "@projects/db/schema/room";
import type { RoomRow } from "@projects/room-protocol/room-kind";

import { RoomActor } from "./room-actor";
import type { RoomActorDeps, SignalSink } from "./room-actor";
import { roomKindModule } from "./room-kinds";
import { defaultRoomMeter } from "./room-metrics";
import type { RoomServerDb } from "./types";

export type RegistryDeps = {
  db?: RoomServerDb;
  now?: () => number;
  nextEventId?: () => string;
};

export type ResolvedRoom = { actor: RoomActor; row: RoomRow };

const actors = new Map<string, RoomActor>();

// Slug → resident Room, so the WS handlers (called on every open, message and
// close) skip the room-table read once a Room is in memory. A Room's row
// never changes or goes away after create, so an entry can't go stale.
const residentBySlug = new Map<string, ResolvedRoom>();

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
  const resident = residentBySlug.get(slug);

  if (resident !== undefined) {
    return resident;
  }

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
    return remember({ actor: cached, row: roomRow });
  }

  const actorDeps: RoomActorDeps = { db: dbInst };

  if (signalSink !== undefined) {
    actorDeps.signalSink = signalSink;
  }

  if (deps.now !== undefined) {
    actorDeps.now = deps.now;
  }

  if (deps.nextEventId !== undefined) {
    actorDeps.nextEventId = deps.nextEventId;
  }

  const actor = new RoomActor(roomRow, roomKindModule(roomRow.kind), actorDeps);
  actors.set(roomRow.id, actor);

  return remember({ actor, row: roomRow });
}

function remember(resolved: ResolvedRoom): ResolvedRoom {
  residentBySlug.set(resolved.row.slug, resolved);

  return resolved;
}

export function resetRegistryForTests(): void {
  actors.clear();
  residentBySlug.clear();
}

export function iterateActors(): Iterable<RoomActor> {
  return actors.values();
}

// A User renamed themselves (`account.updateProfile`): each Room in memory
// that they're a Member of announces it. Rooms not in memory read the new
// name when they next load. In-process only, as the registry is.
export function renameMemberEverywhere(userId: string, displayName: string): void {
  for (const actor of actors.values()) {
    actor.renameMember(userId, displayName);
  }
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
