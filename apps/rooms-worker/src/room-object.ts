import { type } from "arktype";
import { DurableObject } from "cloudflare:workers";

import type { EventEnvelope } from "@projects/room-protocol/envelope";
import { decodeIntent, systemOnlyIntent } from "@projects/room-protocol/kinds";
import type { ActorIntent, DriverContext, SeatHolder } from "@projects/room-protocol/room-kind";
import { createDebounceState } from "@projects/room-server/debounce";
import type { NextRoomFacts } from "@projects/room-server/next-room";
import {
  rejectionEnvelope,
  serverEvent,
  stepRoom,
  viewEnvelope,
} from "@projects/room-server/room-step";
import type { EventClock, RoomStep } from "@projects/room-server/room-step";
import { createSendRateLimitState } from "@projects/room-server/send-rate-limit";

import { writeSignals } from "./analytics-writer";
import type { AnalyticsSinks } from "./analytics-writer";
import { CHAT_HISTORY, debounced, receivesEvent, seatNamesToAnnounce } from "./guest-chat";
import { logEvent } from "./log";
import { RoomAlarm } from "./room-alarm";
import { roomKindOf } from "./room-kinds";
import { RoomListing } from "./room-listing";
import type { ListedRoom } from "./room-listing";
import { foundRoom, loadRoom } from "./room-loader";
import type { LoadedRoom } from "./room-loader";
import {
  afterStep,
  guestIntentRejection,
  guestPlayerId,
  isGuestSecret,
  nextRoomFacts,
  nextRoomRefusal,
  slugFor,
  visibilityOf,
} from "./room-session";
import type { TableFacts } from "./room-session";
import { RoomStore } from "./room-store";
import type { Founding, SqlUsage } from "./room-store";
import { dueVacates, timerDue, VACATE_GRACE_MS } from "./room-timers";
import { roomSlugOf } from "./routes";

function roleOf(viewerId: string | null): "guest" | "spectator" {
  return viewerId === null ? "spectator" : "guest";
}

// What each hibernatable socket remembers about its viewer. Null is a
// Spectator (no guest secret on the handshake).
const attachment = type({ viewerId: "string | null" });

type Attachment = typeof attachment.infer;

// The `fromUserId` of intents the Room feeds itself (bot moves, vacates).
const SYSTEM = "system";

const clock: EventClock = { now: () => Date.now(), nextEventId: () => crypto.randomUUID() };

// One Room, hosted on Cloudflare: the guest-identity twin of the Bun
// RoomActor. The first guest to connect founds the Room. Durable events live
// in this object's SQLite; the in-memory state is rebuilt from them whenever
// the object wakes, so hibernating between moves loses nothing. Timers (the
// bot driver's next tick, freeing a gone guest's Seat, refreshing a Lobby
// Listing) run on the object's one alarm, which survives hibernation where
// `setTimeout` would not.
export class RoomObject extends DurableObject<Env> {
  private room: LoadedRoom | null = null;
  private readonly store: RoomStore;
  private readonly timers: RoomAlarm;
  private readonly listing: RoomListing;
  // Each guest's recent intents, for the kind's send budgets. In memory only:
  // it resets if the object hibernates, which a guest sending fast enough to
  // meet a budget keeps it from doing.
  private readonly sendRateLimit = createSendRateLimitState();
  // When each guest's typing last went out (chat's debounce); in memory too.
  private readonly typingDebounce = createDebounceState();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.store = new RoomStore(ctx.storage);
    this.store.migrate();
    this.timers = new RoomAlarm(ctx.storage);
    this.listing = new RoomListing(this.store, env.LOBBY, (p) => ctx.waitUntil(p));

    void ctx.blockConcurrencyWhile(async () => {
      this.room = loadRoom(this.store, ctx.id.toString());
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
      const founding = { creatorId: viewerId, kind, slug, visibility };
      this.room = foundRoom(this.store, this.ctx.id.toString(), founding);
      logEvent("room_founded", { slug, kind, visibility });
    }

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ viewerId } satisfies Attachment);
    logEvent("guest_attached", { slug: this.slug(), role: roleOf(viewerId) });
    this.sendSeatNames([server], seatHolders(this.room));
    this.sendChatHistory(server);
    this.sendView(server, viewerId);

    // A guest back within the grace keeps their Seat.
    if (viewerId !== null) {
      this.store.cancelVacate(viewerId);
    }

    // Wakes the driver if the Room was unwatched (it idles with no sockets).
    if (this.timers.driverIdle()) {
      this.rescheduleDriver();
    }

    this.syncListing(null);
    await this.arm();

    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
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

    const rateLimits = this.room.kindModule.intentPolicy?.rateLimits ?? [];

    const room = {
      closed: this.room.closed,
      rateLimits,
      holdsSeat: holdsSeat(this.room, viewerId),
    };

    const refused =
      guestIntentRejection(room, this.sendRateLimit, intent, viewerId, clock.now()) ??
      (await this.checkNextRoom(intent, viewerId));

    if (refused !== null) {
      this.reject(ws, intent.intentId, refused);

      return;
    }

    const step = this.apply(intent, viewerId);

    if (step !== null && !step.ok) {
      this.reject(ws, intent.intentId, step.reason);
    }

    await this.arm();
  }

  // Play again from the host must name a Royalty Room of theirs. Guests have
  // no create call, so the next Room's object founds it for the host if
  // nobody has connected to it yet (`foundAsNext`).
  private async checkNextRoom(intent: ActorIntent, viewerId: string): Promise<string | null> {
    if (this.room === null) {
      return null;
    }

    return nextRoomRefusal(
      this.room,
      intent,
      viewerId,
      (founding) => this.env.ROOM.getByName(founding.slug).foundAsNext(founding),
      (error) => logEvent("next_room_failed", { slug: this.slug(), error }, "error"),
    );
  }

  // RPC from a closed Room whose host plays again: founds this Room for them
  // unless it already exists, and says what it is.
  async foundAsNext(founding: Founding): Promise<NextRoomFacts | null> {
    const kind = roomKindOf(founding.kind);

    if (this.room === null && kind !== null) {
      this.room = foundRoom(this.store, this.ctx.id.toString(), { ...founding, kind });
      logEvent("room_founded", { slug: founding.slug, kind, visibility: founding.visibility });
    }

    return nextRoomFacts(this.room);
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    await this.socketGone(ws, code);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.socketGone(ws, 1011);
  }

  // Runs whatever is due: Seats of guests gone past the grace go back to
  // bots, then the driver's tick, then the Listing refresh.
  override async alarm(): Promise<void> {
    const now = clock.now();

    this.timers.fired();

    for (const due of dueVacates(this.store.vacates(), now)) {
      this.store.cancelVacate(due.userId);

      const intent = this.room?.kindModule.vacate?.(due.userId, crypto.randomUUID());

      // A rejection (they'd already left their Seat) needs nothing more.
      if (intent !== undefined) {
        const step = this.apply(intent, SYSTEM);

        if (step?.ok === true) {
          logEvent("seat_vacated", { slug: this.slug() });
        }
      }
    }

    if (this.timers.driverDue(now) && this.ctx.getWebSockets().length > 0) {
      this.timers.setDriver(null);
      this.tickDriver();
    }

    // Checks the Room really is still waiting (a socket may have died without
    // a close reaching it) before confirming its Listing ahead of the Lobby's
    // TTL: a creator waiting for an opponent sends nothing that would wake it.
    this.syncListing(null);

    if (timerDue(this.store.timer("refresh_at"), now) && this.room !== null) {
      await this.listing.refresh(listedRoom(this.room), now);
    }

    await this.arm();
  }

  private async socketGone(ws: WebSocket, code: number): Promise<void> {
    ws.close(code === 1005 || code === 1006 ? 1000 : code, "closing");

    const { viewerId } = attachmentOf(ws);
    const others = this.ctx.getWebSockets().filter((socket) => socket !== ws);

    logEvent("guest_detached", { slug: this.slug(), role: roleOf(viewerId), code });

    // Nobody watching: the bots stop until someone connects again.
    if (others.length === 0) {
      this.timers.setDriver(null);
    }

    const stillHere = others.some((socket) => attachmentOf(socket).viewerId === viewerId);

    if (viewerId !== null && !stillHere && this.room?.kindModule.vacate !== undefined) {
      this.store.scheduleVacate(viewerId, clock.now() + VACATE_GRACE_MS);
    }

    this.syncListing(ws);
    await this.arm();
  }

  // One reducer step, committed and broadcast. Null when there is no Room.
  private apply(intent: ActorIntent, fromUserId: string): RoomStep<unknown> | null {
    const room = this.room;

    if (room === null) {
      return null;
    }

    const step = stepRoom(
      room.kindModule.reducer,
      room.state,
      intent,
      fromUserId,
      room.nextPosition,
      clock,
    );

    if (!step.ok) {
      return step;
    }

    // Persist first, in one transaction: if a write or the prune throws,
    // nothing is stored and the in-memory state never moves.
    const durable = step.events.filter((e) => e.durable);

    if (durable.length > 0) {
      const stored = durable.map((event) => ({
        position: event.position,
        kind: event.kind,
        body: JSON.stringify(event),
      }));

      this.store.appendEvents(stored, room.kindModule.kind);
    }

    const { closed, finished, closeSockets } = afterStep(room, step.events);

    const heard = debounced(
      step.events,
      room.kindModule.intentPolicy?.debounced,
      this.typingDebounce,
      fromUserId,
      clock.now(),
    );

    this.room = { ...room, state: step.state, nextPosition: step.nextPosition, closed, finished };
    this.broadcast(heard);
    this.sendSeatNames(
      this.ctx.getWebSockets(),
      seatNamesToAnnounce(seatHolders(room), seatHolders(this.room)),
    );
    this.rescheduleDriver();
    this.syncListing(null);

    // The host has opened the next Room and everyone has had `room.next` and
    // their last view: their sockets go (clients stop reconnecting on it).
    if (closeSockets) {
      for (const socket of this.ctx.getWebSockets()) {
        socket.close(1000, "room_closed");
      }
    }

    if (step.signals.length > 0) {
      this.ctx.waitUntil(writeSignals(step.signals, this.slug(), this.analyticsSinks()));
    }

    return step;
  }

  // The Room's name in logs and analytics (its object id before it is founded).
  private slug(): string {
    return slugFor(this.room ?? { slug: null }, this.ctx.id.toString());
  }

  private analyticsSinks(): AnalyticsSinks {
    return {
      analytics: this.env.ROYALTY_ANALYTICS,
      archive: this.env.GAME_ARCHIVE,
      log: (event, fields) => {
        logEvent(event, fields, "error");
      },
    };
  }

  // Feeds the driver's chosen intent in now. The state hasn't moved since the
  // tick was scheduled (any change reschedules it), so this is that choice.
  private tickDriver(): void {
    const driver = this.room?.kindModule.driver;

    if (driver === undefined || this.room === null) {
      return;
    }

    const tick = driver.next(this.room.state, driverContext());

    if (tick !== null) {
      this.apply(tick.intent, SYSTEM);
    }
  }

  private rescheduleDriver(): void {
    const driver = this.room?.kindModule.driver;

    if (driver === undefined || this.room === null || this.ctx.getWebSockets().length === 0) {
      this.timers.setDriver(null);

      return;
    }

    const tick = driver.next(this.room.state, driverContext());

    this.timers.setDriver(tick === null ? null : clock.now() + tick.delayMs);
  }

  // `closing` is a socket on its way out that may still be reported as open.
  private syncListing(closing: WebSocket | null): void {
    if (this.room === null) {
      return;
    }

    const connectedGuestIds = this.ctx.getWebSockets().flatMap((socket) => {
      const { viewerId } = attachmentOf(socket);

      return socket === closing || viewerId === null ? [] : [viewerId];
    });

    this.listing.sync(listedRoom(this.room), connectedGuestIds, clock.now());
  }

  private async arm(): Promise<void> {
    await this.timers.arm({
      refreshAt: this.store.timer("refresh_at"),
      vacates: this.store.vacates(),
    });
  }

  // SQLite rows and alarm writes since this object woke, for tests and
  // debugging what a Room costs on the Free plan's daily limits.
  usage(): SqlUsage & { alarmWrites: number } {
    return { ...this.store.usage(), alarmWrites: this.timers.alarmWrites() };
  }

  // Each socket hears the step's events it may (typing only reaches those
  // who can chat), then its own view.
  private broadcast(events: ReadonlyArray<EventEnvelope>): void {
    for (const socket of this.ctx.getWebSockets()) {
      const { viewerId } = attachmentOf(socket);
      const canChat = this.room !== null && holdsSeat(this.room, viewerId) === true;

      for (const event of events) {
        if (receivesEvent(event.kind, canChat)) {
          socket.send(JSON.stringify(redactFor(this.room, event)));
        }
      }

      this.sendView(socket, viewerId);
    }
  }

  // The chat so far, for a socket that just attached (a late arrival, or a
  // guest back after a reload): the Bun server's Room snapshot carries it.
  private sendChatHistory(ws: WebSocket): void {
    for (const body of this.store.recentEvents(CHAT_HISTORY.kind, CHAT_HISTORY.limit)) {
      ws.send(body);
    }
  }

  // Names Seat holders to `sockets` the way the chat reads names: a
  // transient `room.member_online` carrying the Seat's name.
  private sendSeatNames(
    sockets: ReadonlyArray<WebSocket>,
    holders: ReadonlyArray<SeatHolder>,
  ): void {
    const position = this.room?.nextPosition ?? 0;

    for (const { userId, seat, name } of holders) {
      const payload = { userId, slot: seat, displayName: name };

      const online = serverEvent(
        { kind: "room.member_online", payload, durable: false },
        position,
        clock,
      );

      for (const socket of sockets) {
        socket.send(JSON.stringify(online));
      }
    }
  }

  private sendView(ws: WebSocket, viewerId: string | null): void {
    if (this.room === null) {
      return;
    }

    const { kindModule, state, nextPosition } = this.room;
    const view = viewEnvelope(kindModule.reducer, state, viewerId, nextPosition, clock);

    if (view !== null) {
      ws.send(JSON.stringify(view));
    }
  }

  private reject(ws: WebSocket, intentId: string, reason: string): void {
    ws.send(
      JSON.stringify(rejectionEnvelope(intentId, reason, this.room?.nextPosition ?? 0, clock)),
    );
  }
}

function driverContext(): DriverContext {
  return { random: Math.random, nextIntentId: () => crypto.randomUUID() };
}

function listedRoom(room: LoadedRoom): ListedRoom {
  const { slug, kind, visibility, creatorId, closed } = room;

  return {
    slug,
    kind,
    visibility,
    creatorId,
    closed,
    hasOpenSeat: room.kindModule.hasOpenSeat?.(room.state) ?? false,
    table: tableFacts(room),
  };
}

// A table with Seats and a queue (Royalty): its fill now and its queue cap.
function tableFacts(room: LoadedRoom): TableFacts | null {
  const table = room.kindModule.table;

  return table === undefined ? null : { fill: table.fill(room.state), queueCap: table.queueCap };
}

// The Players holding Seats now; none before the Room is founded or in a
// kind without Seats.
function seatHolders(room: LoadedRoom | null): ReadonlyArray<SeatHolder> {
  return room === null ? [] : (room.kindModule.seatHolders?.(room.state) ?? []);
}

// Whether `viewerId` holds a Seat; null in a kind without Seats.
function holdsSeat(room: LoadedRoom, viewerId: string | null): boolean | null {
  if (room.kindModule.seatHolders === undefined) {
    return null;
  }

  return seatHolders(room).some((holder) => holder.userId === viewerId);
}

function redactFor(room: LoadedRoom | null, event: EventEnvelope): EventEnvelope {
  return room?.kindModule.reducer.redact?.(event) ?? event;
}

// Attachments survive hibernation as structured clones; a socket accepted by
// an older deploy may carry another shape, so it is parsed, not trusted.
function attachmentOf(ws: WebSocket): Attachment {
  const parsed = attachment(ws.deserializeAttachment());

  return parsed instanceof type.errors ? { viewerId: null } : parsed;
}
