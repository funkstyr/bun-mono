import { type } from "arktype";
import { DurableObject } from "cloudflare:workers";

import type { EventEnvelope } from "@projects/room-protocol/envelope";
import { decodeEvent, decodeIntent, systemOnlyIntent } from "@projects/room-protocol/kinds";
import type { KnownEvent } from "@projects/room-protocol/kinds";
import type { RoomRow } from "@projects/room-server/types";

import { LOBBY_NAME } from "./lobby-object";
import type { LobbyObject } from "./lobby-object";
import { roomKindOf, reducerFor } from "./room-kinds";
import type { WorkerRoomKind } from "./room-kinds";
import {
  guestPlayerId,
  isGuestSecret,
  rejectionEnvelope,
  stepRoom,
  viewEnvelope,
  visibilityOf,
} from "./room-session";
import type { Clock, RoomReducerAny, Visibility } from "./room-session";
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

type Loaded = { reducer: RoomReducerAny; state: unknown; nextPosition: number };

const clock: Clock = { now: () => Date.now(), nextEventId: () => crypto.randomUUID() };

// One Room, hosted on Cloudflare: the guest-identity twin of the Bun
// RoomActor. The first guest to connect founds the Room (and, for
// tic-tac-toe, plays X). Durable events live in this object's SQLite; the
// in-memory state is rebuilt from them whenever the object wakes, so
// hibernating between moves loses nothing.
export class RoomObject extends DurableObject<Env> {
  private room: Loaded | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);

    void ctx.blockConcurrencyWhile(async () => {
      this.migrate();
      this.room = this.load();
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

      // Not awaited: the handshake never waits on the Lobby.
      if (visibility === "public") {
        this.ctx.waitUntil(this.listInLobby(slug, kind));
      }
    }

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ viewerId } satisfies Attachment);
    this.sendView(server, viewerId);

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
  private async listInLobby(slug: string, kind: WorkerRoomKind): Promise<void> {
    try {
      await this.env.LOBBY.getByName(LOBBY_NAME).list(slug, kind);
    } catch (error) {
      console.error("lobby_list_failed", { slug, error });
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

    const reducer = reducerFor(kind);

    return { reducer, state: reducer.initialState(this.roomRow(creatorId, kind)), nextPosition: 0 };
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

    const reducer = reducerFor(kind);
    const state = reducer.rehydrate(reducer.initialState(this.roomRow(creatorId, kind)), events);

    return { reducer, state, nextPosition };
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
