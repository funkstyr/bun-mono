import { type } from "arktype";
import { DurableObject } from "cloudflare:workers";

import type { EventEnvelope } from "@projects/room-protocol/envelope";
import { decodeEvent, decodeIntent, systemOnlyIntent } from "@projects/room-protocol/kinds";
import type { KnownEvent } from "@projects/room-protocol/kinds";
import type { RoomRow } from "@projects/room-server/types";

import { LISTING_REFRESH_MS } from "./lobby-directory";
import { LOBBY_NAME } from "./lobby-object";
import type { LobbyObject } from "./lobby-object";
import { roomKindOf, runtimeFor } from "./room-kinds";
import type { WorkerRoomKind } from "./room-kinds";
import {
  guestPlayerId,
  isGuestSecret,
  listingStatus,
  rejectionEnvelope,
  stepRoom,
  viewEnvelope,
  visibilityOf,
} from "./room-session";
import type { Clock, ListingStatus, RoomReducerAny, Visibility } from "./room-session";
import { roomSlugOf } from "./routes";

export type Env = {
  ROOM: DurableObjectNamespace<RoomObject>;
  LOBBY: DurableObjectNamespace<LobbyObject>;
  ALLOWED_ORIGINS?: string;
};

// What each hibernatable socket remembers about its viewer. Null is a
// Spectator (no guest secret on the handshake).
const attachment = type({ viewerId: "string | null" });

type Attachment = typeof attachment.infer;

type Founding = {
  creatorId: string;
  kind: WorkerRoomKind;
  slug: string;
  visibility: Visibility;
};

// `slug` is null for Rooms founded before it was stored; they are private.
type Loaded = {
  reducer: RoomReducerAny;
  state: unknown;
  nextPosition: number;
  kind: WorkerRoomKind;
  creatorId: string;
  slug: string | null;
  visibility: Visibility;
};

const clock: Clock = { now: () => Date.now(), nextEventId: () => crypto.randomUUID() };

// One Room, hosted on Cloudflare: the guest-identity twin of the Bun
// RoomActor. The first guest to connect founds the Room (and, for
// tic-tac-toe, plays X). Durable events live in this object's SQLite; the
// in-memory state is rebuilt from them whenever the object wakes, so
// hibernating between moves loses nothing.
export class RoomObject extends DurableObject<Env> {
  private room: Loaded | null = null;

  // What the Lobby was last told about this Room, kept in `meta` so that a
  // Room waking from hibernation doesn't repeat itself.
  private listing: ListingStatus = "delisted";

  private lobby: DurableObjectStub<LobbyObject> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);

    void ctx.blockConcurrencyWhile(async () => {
      this.migrate();
      this.room = this.load();
      this.listing = this.loadListing();
    });
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected a WebSocket upgrade", { status: 426 });
    }

    const url = new URL(request.url);
    const secret = url.searchParams.get("guest");
    const viewerId = secret !== null && isGuestSecret(secret) ? await guestPlayerId(secret) : null;

    const kind = roomKindOf(url.searchParams.get("kind"));
    const slug = roomSlugOf(url.pathname);

    // Only the founding handshake's `visibility` counts: once the Room
    // exists, no later handshake can make a private Room public.
    if (this.room === null && viewerId !== null && kind !== null && slug !== null) {
      const visibility = visibilityOf(url.searchParams.get("visibility"));
      this.room = this.found({ creatorId: viewerId, kind, slug, visibility });
    }

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ viewerId } satisfies Attachment);
    this.sendView(server, viewerId);
    this.syncListing(null);

    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    if (message instanceof ArrayBuffer) {
      return;
    }

    const { viewerId } = attachmentOf(ws);
    const decoded = decodeIntent(message);

    if (!decoded.ok) {
      this.reject(ws, decoded.intentId, decoded.error);

      return;
    }

    const intent = decoded.value;

    if (intent.kind === "room.leave") {
      this.reject(ws, intent.intentId, "unsupported_intent");

      return;
    }

    if (systemOnlyIntent[intent.kind]) {
      this.reject(ws, intent.intentId, "system_only_intent");

      return;
    }

    if (viewerId === null || this.room === null) {
      this.reject(ws, intent.intentId, "spectator_cannot_act");

      return;
    }

    const room = this.room;
    const step = stepRoom(room.reducer, room.state, intent, viewerId, room.nextPosition, clock);

    if (!step.ok) {
      ws.send(JSON.stringify(step.rejection));

      return;
    }

    // Persist first: if the write throws, the in-memory state never moves.
    for (const event of step.events.filter((e) => e.durable)) {
      this.ctx.storage.sql.exec(
        "INSERT INTO event (position, body) VALUES (?, ?)",
        event.position,
        JSON.stringify(event),
      );
    }

    this.room = { ...room, state: step.state, nextPosition: step.nextPosition };
    this.broadcast(step.events);
    this.syncListing(null);
  }

  override webSocketClose(ws: WebSocket): void {
    this.syncListing(ws);
  }

  override webSocketError(ws: WebSocket): void {
    this.syncListing(ws);
  }

  // Works out whether the Lobby should list this Room from the sockets open
  // right now (never from counts in memory, which hibernation forgets) and
  // tells the Lobby only when that changes. `closing` is a socket on its
  // way out that may still be reported as open.
  private syncListing(closing: WebSocket | null): void {
    const room = this.room;

    if (room === null || room.slug === null) {
      return;
    }

    const connectedGuestIds = this.ctx.getWebSockets().flatMap((socket) => {
      const { viewerId } = attachmentOf(socket);

      return socket === closing || viewerId === null ? [] : [viewerId];
    });

    const next = listingStatus({
      visibility: room.visibility,
      creatorId: room.creatorId,
      hasOpenSeat: runtimeFor(room.kind).hasOpenSeat(room.state),
      connectedGuestIds,
    });

    if (next === this.listing) {
      return;
    }

    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO meta (key, value) VALUES ('listing', ?)",
      next,
    );
    this.listing = next;

    // A listed Room refreshes its Listing on an alarm, since a creator
    // waiting for an opponent sends nothing that would wake the Room.
    this.ctx.waitUntil(
      next === "listed"
        ? this.ctx.storage.setAlarm(Date.now() + LISTING_REFRESH_MS)
        : this.ctx.storage.deleteAlarm(),
    );

    // Not awaited: neither a handshake nor a move waits on the Lobby.
    this.ctx.waitUntil(this.tellLobby(room.slug, room.kind, next));
  }

  // Confirms a still-waiting Room's Listing before the Lobby's TTL drops it,
  // after checking it really is still waiting (a socket may have died
  // without a close reaching this Room).
  override async alarm(): Promise<void> {
    this.syncListing(null);

    const room = this.room;

    if (this.listing !== "listed" || room === null || room.slug === null) {
      return;
    }

    await this.tellLobby(room.slug, room.kind, "listed");
    await this.ctx.storage.setAlarm(Date.now() + LISTING_REFRESH_MS);
  }

  private broadcast(events: ReadonlyArray<EventEnvelope>): void {
    for (const socket of this.ctx.getWebSockets()) {
      for (const event of events) {
        socket.send(JSON.stringify(redactFor(this.room, event)));
      }

      this.sendView(socket, attachmentOf(socket).viewerId);
    }
  }

  private sendView(ws: WebSocket, viewerId: string | null): void {
    if (this.room === null) {
      return;
    }

    const view = viewEnvelope(
      this.room.reducer,
      this.room.state,
      viewerId,
      this.room.nextPosition,
      clock,
    );

    if (view !== null) {
      ws.send(JSON.stringify(view));
    }
  }

  private reject(ws: WebSocket, intentId: string, reason: string): void {
    ws.send(
      JSON.stringify(rejectionEnvelope(intentId, reason, this.room?.nextPosition ?? 0, clock)),
    );
  }

  private migrate(): void {
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS event (position INTEGER PRIMARY KEY, body TEXT NOT NULL);
    `);
  }

  // The Lobby is a convenience: a failed call is logged and play goes on.
  // Calls share one stub, so a quick list → delist arrives in that order; a
  // stub that has thrown may be broken, so the next call gets a fresh one.
  private async tellLobby(
    slug: string,
    kind: WorkerRoomKind,
    status: ListingStatus,
  ): Promise<void> {
    this.lobby ??= this.env.LOBBY.getByName(LOBBY_NAME);
    const lobby = this.lobby;

    try {
      if (status === "delisted") {
        await lobby.delist(slug);

        return;
      }

      // A full Lobby refuses new Rooms; the next refresh tries again.
      if (!(await lobby.list(slug, kind))) {
        console.warn("lobby_full", { slug });
      }
    } catch (error) {
      this.lobby = null;
      console.error("lobby_sync_failed", { slug, status, error });
    }
  }

  private found(founding: Founding): Loaded {
    const { creatorId, kind, slug, visibility } = founding;

    this.ctx.storage.sql.exec(
      "INSERT INTO meta (key, value) VALUES ('creator', ?), ('kind', ?), ('slug', ?), ('visibility', ?)",
      creatorId,
      kind,
      slug,
      visibility,
    );

    const { reducer } = runtimeFor(kind);
    const state = reducer.initialState(this.roomRow(creatorId, kind));

    return { reducer, state, nextPosition: 0, kind, creatorId, slug, visibility };
  }

  private load(): Loaded | null {
    const meta = new Map<string, string>();

    for (const row of this.ctx.storage.sql.exec<{ key: string; value: string }>(
      "SELECT key, value FROM meta",
    )) {
      meta.set(row.key, row.value);
    }

    const creatorId = meta.get("creator");
    const kind = roomKindOf(meta.get("kind") ?? null);

    if (creatorId === undefined || kind === null) {
      return null;
    }

    const events: Array<KnownEvent> = [];
    let nextPosition = 0;

    for (const row of this.ctx.storage.sql.exec<{ position: number; body: string }>(
      "SELECT position, body FROM event ORDER BY position",
    )) {
      const parsed = decodeEvent(row.body);

      if (parsed.ok) {
        events.push(parsed.value);
      }

      nextPosition = row.position + 1;
    }

    const { reducer } = runtimeFor(kind);
    const state = reducer.rehydrate(reducer.initialState(this.roomRow(creatorId, kind)), events);
    const slug = meta.get("slug") ?? null;
    const visibility = visibilityOf(meta.get("visibility"));

    return { reducer, state, nextPosition, kind, creatorId, slug, visibility };
  }

  private loadListing(): ListingStatus {
    const rows = this.ctx.storage.sql.exec<{ value: string }>(
      "SELECT value FROM meta WHERE key = 'listing'",
    );

    return rows.toArray()[0]?.value === "listed" ? "listed" : "delisted";
  }

  private roomRow(creatorId: string, kind: WorkerRoomKind): RoomRow {
    return {
      id: this.ctx.id.toString(),
      slug: this.ctx.id.toString(),
      kind,
      name: null,
      createdBy: creatorId,
      createdAt: 0,
    };
  }
}

function redactFor(room: Loaded | null, event: EventEnvelope): EventEnvelope {
  return room?.reducer.redact?.(event) ?? event;
}

// Attachments survive hibernation as structured clones; a socket accepted by
// an older deploy may carry another shape, so it is parsed, not trusted.
function attachmentOf(ws: WebSocket): Attachment {
  const parsed = attachment(ws.deserializeAttachment());

  return parsed instanceof type.errors ? { viewerId: null } : parsed;
}
