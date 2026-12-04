import { SpanStatusCode, trace } from "@opentelemetry/api";
import type { Meter } from "@opentelemetry/api";
import { Clock, Effect, Semaphore } from "effect";
import { customAlphabet } from "nanoid";

import type { EventEnvelope } from "@projects/room-protocol/envelope";
import {
  broadcastToSpectators,
  isEventKind,
  systemOnlyIntent,
} from "@projects/room-protocol/kinds";
import { MEMBERSHIP_CAP, ROOM_MEMBER_CAP, VACATE_GRACE_MS } from "@projects/room-protocol/limits";
import type {
  MemberJoinedPayload,
  MemberLeftPayload,
  MemberOfflinePayload,
  MemberOnlinePayload,
  MemberRenamedPayload,
} from "@projects/room-protocol/member-events";
import type {
  ActorIntent,
  RoomKindModule,
  RoomRow,
  RoomSignal,
} from "@projects/room-protocol/room-kind";
import type {
  RoomMember,
  RoomSnapshotPayload,
  SpectatorReason,
} from "@projects/room-protocol/system";

import { clockFromNow } from "./actor-clock";
import { SessionRevalidator } from "./auth-revalidate";
import { createDebounceState, debouncedEventGoesOut } from "./debounce";
import { DriverLoop, scheduleWithTimeout } from "./driver-loop";
import type { ScheduleFn } from "./driver-loop";
import {
  allocateSlot,
  countMembershipsForUser,
  deleteMemberRow,
  deleteStaleMember,
  insertMemberRow,
  loadDisplayName,
  loadStaleMembers,
  setMemberLastSeen,
} from "./member-presence";
import type { MemberInfo } from "./member-presence";
import { closedRoomRejection, nextRoomRejection, nextRoomToCheck } from "./next-room";
import { loadNextRoomFacts } from "./next-room-lookup";
import { persistAndPruneEvent, rehydrateRoom } from "./room-actor-persistence";
import { defaultRoomMeter, roomMetrics } from "./room-metrics";
import type { IntentOutcome, RoomMetrics } from "./room-metrics";
import {
  closesRoom,
  finishesRoom,
  rejectionEnvelope,
  replayLog,
  serverEvent,
  stepRoom,
  viewEnvelope,
} from "./room-step";
import type { EventClock, RoomStep } from "./room-step";
import { createSendRateLimitState, rateLimitRejection } from "./send-rate-limit";
import type { SendRateLimitState } from "./send-rate-limit";
import { TTL_MS } from "./ttl";
import type { ActorReducer, Connection, RoomServerDb } from "./types";

const SNAPSHOT_EVENT_COUNT = 100;

const tracer = trace.getTracer("@projects/room-server");

const idAlphabet = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ0123456789";
const generateEventId = customAlphabet(idAlphabet, 21);

// The `fromUserId` a driver's synthetic intents carry. Not a real User id.
export const SYSTEM_USER_ID = "system";

export type RoomActorDeps = {
  db: RoomServerDb;
  now?: () => number;
  nextEventId?: () => string;
  // Runs the kind's driver ticks and vacate graces.
  schedule?: ScheduleFn;
  random?: () => number;
  // Where the Room's OpenTelemetry metrics go; the global meter by default.
  meter?: Meter;
  // Also receives every game signal (e.g. to archive finished Royalty Games).
  // A throw is logged and ignored: analytics never affect play.
  signalSink?: SignalSink;
};

export type SignalSink = (signal: RoomSignal, room: { slug: string }) => void;

type PromoteResult = { ok: true } | { ok: false; reason: "room_full" | SpectatorReason };

// Ties each member-lifecycle event kind to its payload so a mismatched
// kind/payload pair fails to type-check.
type SystemEventPayloads = {
  "room.member_joined": MemberJoinedPayload;
  "room.member_left": MemberLeftPayload;
  "room.member_online": MemberOnlinePayload;
  "room.member_offline": MemberOfflinePayload;
  "room.member_renamed": MemberRenamedPayload;
};

export class RoomActor {
  private readonly room: RoomRow;
  // The Room kind's module: its reducer and the rules the actor applies
  // around it (driver, vacate, Member cap, intent throttles, metrics).
  private readonly kindModule: RoomKindModule;
  private readonly reducer: ActorReducer;
  private readonly db: RoomServerDb;
  private readonly now: () => number;
  private readonly nextEventId: () => string;
  private readonly eventClock: EventClock;
  private readonly connections = new Map<string, Connection>();
  private readonly connectionsByUser = new Map<string, Set<string>>();
  private readonly members = new Map<string, MemberInfo>();
  // Connection ids attached without a slot — anonymous Spectators and authenticated joiners who found the Room full.
  private readonly spectators = new Set<string>();
  // Last broadcast of the kind's debounced event per Member (chat typing).
  private readonly lastDebouncedAt = createDebounceState();
  private readonly sessions = new SessionRevalidator();
  private readonly clock: Clock.Clock;
  // Rolling-window timestamps per send budget and Member (chat messages,
  // Royalty's game actions and tribute). Pruned in place on each check.
  private readonly sendRateLimit: SendRateLimitState = createSendRateLimitState();
  private readonly admissionLock = Semaphore.makeUnsafe(1);
  // Serialises reducer steps, so a driver tick and a Member intent never
  // interleave across the awaits between `handle` and committing its state.
  private readonly dispatchLock = Semaphore.makeUnsafe(1);
  private readonly driverLoop: DriverLoop<unknown, ActorIntent> | null;
  private readonly schedule: ScheduleFn;
  // Cancels for the grace of each Player whose last connection closed.
  private readonly vacateTimers = new Map<string, () => void>();
  private readonly metrics: RoomMetrics;
  private readonly signalSink: SignalSink | undefined;
  private state: unknown;
  private recentDurableEvents: Array<EventEnvelope> = [];
  private nextPosition = 0;
  private rehydrated = false;
  // Set once `room.closed` is out (a Royalty host closed the Room): every
  // later intent but the host's Play again is refused.
  private closed = false;
  // Set once `room.next` is out: the host has sent everyone on to the next
  // Room, so Play again is refused without a lookup.
  private finished = false;
  private readonly rehydrateLock = Semaphore.makeUnsafe(1);

  constructor(room: RoomRow, kindModule: RoomKindModule, deps: RoomActorDeps) {
    this.room = room;
    this.kindModule = kindModule;
    this.reducer = kindModule.reducer;
    this.db = deps.db;
    this.now = deps.now ?? (() => Date.now());
    this.nextEventId = deps.nextEventId ?? generateEventId;
    this.eventClock = { now: this.now, nextEventId: this.nextEventId };
    this.state = this.reducer.initialState(room);
    this.clock = clockFromNow(this.now);
    this.metrics = roomMetrics(deps.meter ?? defaultRoomMeter(), kindModule);
    this.signalSink = deps.signalSink;
    this.schedule = deps.schedule ?? scheduleWithTimeout;
    this.driverLoop =
      kindModule.driver === undefined
        ? null
        : new DriverLoop({
            driver: kindModule.driver,
            schedule: this.schedule,
            random: deps.random ?? Math.random,
            nextIntentId: this.nextEventId,
            dispatch: async (intent) => (await this.dispatch(intent, SYSTEM_USER_ID)).ok,
          });
  }

  get kind(): RoomRow["kind"] {
    return this.room.kind;
  }

  get connectionCount(): number {
    return this.connections.size;
  }

  get nextPositionForTests(): number {
    return this.nextPosition;
  }

  async attach(conn: Connection): Promise<void> {
    await this.ensureRehydrated();

    // Lazy-on-connect sweep. Runs before the admission check so a returning
    // User whose own row has expired re-joins as a new Member (with
    // whatever slot is now free), not as their stale ghost. Cheap when
    // there are no stale rows: a single indexed query that returns nothing.
    await this.sweepStaleMembers();

    if (conn.userId === null) {
      this.attachAsSpectator(conn);

      return;
    }

    // A returning Member may have renamed themselves while away. Read their
    // name before anything below, which runs without yielding until the
    // presence update, so a leave can't slip in between.
    const currentName = await this.nameIfComingOnline(conn.userId);

    let existing = this.members.get(conn.userId);

    if (existing === undefined) {
      // Snapshot reason lets the client prompt "leave one first" instead of sitting silently as a read-only Spectator.
      const underCap = await this.isUnderMembershipCap(conn.userId);

      if (!underCap) {
        this.attachAsSpectator(conn, "membership_cap");

        return;
      }

      const allocated = await this.ensureAdmitted(conn.userId);

      if (allocated === null) {
        // Full Room: downgrade to Spectator rather than close so the client can read along and wait for a slot.
        this.attachAsSpectator(conn);

        return;
      }

      existing = allocated;
    }

    const wasOnline = this.isUserOnline(conn.userId);

    this.connections.set(conn.connectionId, conn);
    this.trackConnectionForUser(conn, conn.userId);

    if (!wasOnline) {
      const displayName = currentName ?? existing.displayName;
      this.members.set(conn.userId, { ...existing, displayName, lastSeenAt: null });
      // Persist lastSeenAt=null so a future cold-start reads "currently
      // online" correctly until the next detach overwrites it.
      await setMemberLastSeen(this.db, this.room.id, conn.userId, null);
      this.emitTransient("room.member_online", {
        userId: conn.userId,
        slot: existing.slot,
        displayName,
      });
    }

    this.metrics.connectionOpened("member");
    conn.send(this.buildSnapshot(conn));
    this.afterAttach(conn);
  }

  private attachAsSpectator(conn: Connection, reason?: SpectatorReason): void {
    this.connections.set(conn.connectionId, conn);
    this.spectators.add(conn.connectionId);
    this.metrics.connectionOpened("spectator");
    conn.send(this.buildSnapshot(conn, reason));
    this.afterAttach(conn);
  }

  // A newcomer gets the kind's view right after the Room snapshot, and the
  // driver wakes if the Room was unwatched.
  private afterAttach(conn: Connection): void {
    this.sendView(conn);
    this.driverLoop?.ensureRunning(this.state);
  }

  // A Member renamed themselves while this Room is in memory: everyone here
  // hears the new name (rosters and old messages re-render) and later
  // snapshots carry it. Nothing for a non-Member or an unchanged name; a Room
  // loaded later reads the name afresh.
  renameMember(userId: string, displayName: string): void {
    const info = this.members.get(userId);

    if (info === undefined || info.displayName === displayName) {
      return;
    }

    this.members.set(userId, { ...info, displayName });
    this.emitTransient("room.member_renamed", { userId, displayName });
  }

  async detach(conn: Connection): Promise<void> {
    if (this.connections.delete(conn.connectionId)) {
      this.metrics.connectionClosed();
    }

    Effect.runSync(this.sessions.forget(conn.connectionId));

    if (this.connections.size === 0) {
      this.driverLoop?.stop();
    }

    // Spectators have no slot, row, or presence — the count shift is observed on the next snapshot, not broadcast.
    if (this.spectators.delete(conn.connectionId)) {
      return;
    }

    const userId = conn.userId;

    if (userId === null) {
      return;
    }

    const userConns = this.connectionsByUser.get(userId);

    if (userConns === undefined) {
      return;
    }

    userConns.delete(conn.connectionId);

    if (userConns.size > 0) {
      return;
    }

    this.connectionsByUser.delete(userId);

    const info = this.members.get(userId);

    if (info === undefined) {
      return;
    }

    const lastSeenAt = this.now();
    this.members.set(userId, { ...info, lastSeenAt });

    await setMemberLastSeen(this.db, this.room.id, userId, lastSeenAt);

    this.emitTransient("room.member_offline", {
      userId,
      slot: info.slot,
    });

    this.startVacateGrace(userId);
  }

  // A Player gone past the grace has their Seat or queue spot freed, through
  // the reducer like any other intent. Reconnecting first cancels it. A
  // Player with neither is refused (`not_seated`) and nothing happens.
  private startVacateGrace(userId: string): void {
    if (this.kindModule.vacate === undefined) {
      return;
    }

    this.vacateTimers.get(userId)?.();

    const cancel = this.schedule(async () => {
      this.vacateTimers.delete(userId);

      if (this.isUserOnline(userId)) {
        return;
      }

      await this.dispatchVacate(userId);
    }, VACATE_GRACE_MS);

    this.vacateTimers.set(userId, cancel);
  }

  // Periodic sweeper entrypoint. Also runs lazily on attach. Queries the DB
  // for rows whose `last_seen_at` is past TTL, then for each one does a
  // conditional DELETE — a User who reconnects between the SELECT and the
  // DELETE keeps their slot, and the corresponding `member_left` event is
  // suppressed.
  async sweepStaleMembers(): Promise<void> {
    await this.ensureRehydrated();

    const threshold = this.now() - TTL_MS;
    const stale = await loadStaleMembers(this.db, this.room.id, threshold);

    if (stale.length === 0) {
      return;
    }

    for (const { userId, slot } of stale) {
      // eslint-disable-next-line no-await-in-loop -- monotonic position assignment requires sequential emission
      const deleted = await deleteStaleMember(this.db, this.room.id, userId, threshold);

      if (!deleted) {
        continue;
      }

      this.members.delete(userId);

      // eslint-disable-next-line no-await-in-loop -- monotonic position assignment requires sequential emission
      await this.emitDurableSystem("room.member_left", {
        userId,
        slot,
        reason: "ttl_expired",
      });
    }
  }

  // WS path for `room.leave`. Routed from `ws-upgrade` since the chat reducer doesn't see room-namespace intents.
  async leave(conn: Connection, intentId: string): Promise<void> {
    if (conn.userId === null || this.spectators.has(conn.connectionId)) {
      this.sendRejection(conn, intentId, "not_a_member");

      return;
    }

    const ok = await this.leaveAsMember(conn.userId);

    if (!ok) {
      this.sendRejection(conn, intentId, "not_a_member");
    }
  }

  // Shared handler for WS `room.leave` and the orpc procedure. Returns false if `userId` isn't a Member; on success demotes the User's connections to Spectator (kept open for reading) and emits a durable member_left.
  async leaveAsMember(userId: string): Promise<boolean> {
    await this.ensureRehydrated();

    const info = this.members.get(userId);

    if (info === undefined) {
      return false;
    }

    const userConns = this.connectionsByUser.get(userId);

    if (userConns !== undefined) {
      for (const connId of userConns) {
        this.spectators.add(connId);
      }

      this.connectionsByUser.delete(userId);
    }

    this.members.delete(userId);
    await deleteMemberRow(this.db, this.room.id, userId);

    await this.emitDurableSystem("room.member_left", {
      userId,
      slot: info.slot,
      reason: "left",
    });

    await this.vacateNow(userId);

    return true;
  }

  // A Member who left holds no Seat or queue spot: free it now, through the
  // reducer, and drop any pending grace (it would never run once they're no
  // longer a Member, so the Game would wait on their Seat for good).
  private async vacateNow(userId: string): Promise<void> {
    this.vacateTimers.get(userId)?.();
    this.vacateTimers.delete(userId);

    await this.dispatchVacate(userId);
  }

  // The kind's system intent freeing `userId`'s Seat or queue spot, if the
  // kind has Seats.
  private async dispatchVacate(userId: string): Promise<void> {
    const intent = this.kindModule.vacate?.(userId, this.nextEventId());

    if (intent !== undefined) {
      await this.dispatch(intent, SYSTEM_USER_ID);
    }
  }

  submit(conn: Connection, intent: ActorIntent): Promise<void> {
    const attributes = { "room.kind": this.room.kind, "room.intent.kind": intent.kind };

    return tracer.startActiveSpan(`room.intent ${intent.kind}`, { attributes }, async (span) => {
      const startedAt = this.now();

      try {
        const outcome = await this.handleSubmit(conn, intent);

        if (outcome.outcome === "rejected") {
          this.sendRejection(conn, intent.intentId, outcome.reason);
          span.setAttribute("room.intent.reason", outcome.reason);
        }

        span.setAttribute("room.intent.outcome", outcome.outcome);
        this.metrics.intentHandled(intent.kind, outcome, this.now() - startedAt);
      } catch (error) {
        span.recordException(error instanceof Error ? error : String(error));
        span.setStatus({ code: SpanStatusCode.ERROR });
        throw error;
      } finally {
        span.end();
      }
    });
  }

  private async handleSubmit(conn: Connection, intent: ActorIntent): Promise<IntentOutcome> {
    await this.ensureRehydrated();

    if (systemOnlyIntent[intent.kind]) {
      return rejected("system_only_intent");
    }

    const closedRefusal = closedRoomRejection(this.closed, intent);

    if (closedRefusal !== null) {
      return rejected(closedRefusal);
    }

    const stillAuthorised = await this.revalidateConnection(conn);

    if (!stillAuthorised) {
      return rejected("auth_lost");
    }

    const member = await this.resolveSubmittingMember(conn);

    if (!member.ok) {
      return rejected(member.reason);
    }

    const limited = rateLimitRejection(
      this.kindModule.intentPolicy?.rateLimits ?? [],
      this.sendRateLimit,
      intent.kind,
      member.userId,
      this.now(),
    );

    if (limited !== null) {
      return rejected(limited);
    }

    const nextRefusal = await this.checkNextRoom(intent, member.userId);

    if (nextRefusal !== null) {
      return rejected(nextRefusal);
    }

    const result = await this.dispatch(intent, member.userId);

    return result.ok ? { outcome: "accepted" } : rejected(result.reason);
  }

  // Play again from the host must name a Royalty Room they created (it is
  // already open: the client created it first), never anywhere else.
  private async checkNextRoom(intent: ActorIntent, fromUserId: string): Promise<string | null> {
    const standing = { host: this.room.createdBy, closed: this.closed, finished: this.finished };
    const nextSlug = nextRoomToCheck(intent, fromUserId, standing);

    if (nextSlug === null) {
      return null;
    }

    const next = await loadNextRoomFacts(this.db, nextSlug);

    return nextRoomRejection(this.room, fromUserId, nextSlug, next);
  }

  // One reducer step: handle, commit, persist and broadcast what it emitted,
  // then refresh every connection's view and the driver. Under the dispatch
  // lock, so steps apply in arrival order.
  private dispatch(intent: ActorIntent, fromUserId: string): Promise<RoomStep<unknown>> {
    const step = Effect.tryPromise({
      try: () => this.dispatchUnlocked(intent, fromUserId),
      catch: (cause) => cause,
    });

    return this.run(Semaphore.withPermit(this.dispatchLock, step));
  }

  private async dispatchUnlocked(
    intent: ActorIntent,
    fromUserId: string,
  ): Promise<RoomStep<unknown>> {
    // Checked again under the lock: an intent whose checks were still running
    // when the Room closed must not reach a reducer (chat has no closed rule).
    const closedRefusal = closedRoomRejection(this.closed, intent);

    if (closedRefusal !== null) {
      return { ok: false, reason: closedRefusal };
    }

    const step = stepRoom(
      this.reducer,
      this.state,
      intent,
      fromUserId,
      this.nextPosition,
      this.eventClock,
    );

    if (!step.ok) {
      return step;
    }

    const debounced = this.kindModule.intentPolicy?.debounced;

    for (const ev of step.events) {
      // Server-side debounce of the kind's debounced event (chat typing).
      // The reducer is pure; the debounce map lives on the actor and is
      // consulted before broadcast so a swallowed ping consumes nothing — no
      // position increment, no listener wakeup.
      if (
        debounced !== undefined &&
        ev.kind === debounced.eventKind &&
        !debouncedEventGoesOut(this.lastDebouncedAt, fromUserId, debounced.ms, this.now())
      ) {
        continue;
      }

      // Transient events from the reducer use `nextPosition` as a marker for
      // "the state up to here" but do not claim a slot — matches the
      // `emitTransient` shape for `room.member_online` / `room.member_offline`.
      // The position moves before the write, so a failed write never hands
      // its slot to the next step.
      if (ev.durable) {
        this.nextPosition = ev.position + 1;
        // eslint-disable-next-line no-await-in-loop -- monotonic position assignment requires sequential persistence
        await this.persistAndPrune(ev);
        this.pushRecentDurable(ev);
      }

      this.broadcast(ev);
    }

    this.state = step.state;

    for (const signal of step.signals) {
      this.metrics.gameSignalled(signal);
      this.sinkSignal(signal);
    }

    this.afterStateChange();

    if (closesRoom(step.events)) {
      this.closed = true;
    }

    if (finishesRoom(step.events)) {
      this.finished = true;
      this.closeConnections();
    }

    return step;
  }

  // The host has opened the next Room: everyone has had `room.next` and their
  // last view, so their sockets go (clients stop reconnecting on `room.next`).
  private closeConnections(): void {
    for (const conn of this.connections.values()) {
      conn.close(1000, "room_closed");
    }
  }

  private sinkSignal(signal: RoomSignal): void {
    try {
      this.signalSink?.(signal, { slug: this.room.slug });
    } catch (error) {
      console.error("signal_sink_failed", { slug: this.room.slug, kind: signal.kind, error });
    }
  }

  private afterStateChange(): void {
    for (const conn of this.connections.values()) {
      this.sendView(conn);
    }

    if (this.connections.size > 0) {
      this.driverLoop?.reschedule(this.state);
    }
  }

  private sendView(conn: Connection): void {
    const view = viewEnvelope(
      this.reducer,
      this.state,
      conn.userId,
      this.nextPosition,
      this.eventClock,
    );

    if (view !== null) {
      conn.send(view);
    }
  }

  // Returns true if the connection should continue acting as a Member.
  // Returns false (after performing the demotion) when the handshake-time
  // cookie is no longer valid; the caller emits the `auth_lost` rejection.
  // The check is skipped for Spectator connections (no Member to demote)
  // and for connections without a `revalidateAuth` hook (tests).
  private async revalidateConnection(conn: Connection): Promise<boolean> {
    if (conn.revalidateAuth === undefined) {
      return true;
    }

    if (this.spectators.has(conn.connectionId)) {
      return true;
    }

    if (conn.userId === null) {
      return true;
    }

    // Cached ~60s per conn; fail-open on lookup errors (see SessionRevalidator).
    const check = await this.run(
      this.sessions.check(conn.connectionId, conn.userId, conn.revalidateAuth),
    );

    if (check === "lost") {
      await this.demoteToSpectator(conn);

      return false;
    }

    return true;
  }

  // Runs an Effect against the actor's injected clock.
  private run<A, E>(effect: Effect.Effect<A, E>): Promise<A> {
    return Effect.runPromise(effect.pipe(Effect.provideService(Clock.Clock, this.clock)));
  }

  // Demotes a Member connection in place to a Spectator. The `room_member`
  // row stays — the User keeps their slot and will re-promote on a future
  // intent if the cookie comes back valid. The conn keeps receiving
  // broadcasts; it just can't act until promotion.
  private async demoteToSpectator(conn: Connection): Promise<void> {
    const userId = conn.userId;

    if (userId === null) {
      return;
    }

    const userConns = this.connectionsByUser.get(userId);

    if (userConns !== undefined) {
      userConns.delete(conn.connectionId);

      if (userConns.size === 0) {
        this.connectionsByUser.delete(userId);
      }
    }

    this.spectators.add(conn.connectionId);
    conn.userId = null;
    Effect.runSync(this.sessions.forget(conn.connectionId));

    // Mirror the `detach` "last conn drops" path: the Member is now
    // effectively offline. Persist `lastSeenAt` so the TTL sweep can free
    // the slot if the User never reconnects, and emit `member_offline`.
    if (this.isUserOnline(userId)) {
      return;
    }

    const info = this.members.get(userId);

    if (info === undefined) {
      return;
    }

    const lastSeenAt = this.now();
    this.members.set(userId, { ...info, lastSeenAt });
    await setMemberLastSeen(this.db, this.room.id, userId, lastSeenAt);
    this.emitTransient("room.member_offline", {
      userId,
      slot: info.slot,
    });
  }

  private ensureAdmitted(userId: string): Promise<MemberInfo | null> {
    // Serialize admissions across all users. Two concurrent first-attaches
    // (same or different users) would otherwise both read an empty / stale
    // `members.values()` between awaits — same user races into a PK
    // violation on (roomId, userId); different users race into a unique
    // violation on (roomId, slotIndex). The one-permit lock lets each
    // admission run to completion before the next reads taken slots, and
    // releases on failure so one bad insert can't wedge later admissions.
    // Same-user races also fold in: the second caller re-checks `members`
    // once it holds the permit and finds the row the first one inserted.
    const admit = Effect.suspend(() => {
      const existing = this.members.get(userId);

      if (existing !== undefined) {
        return Effect.succeed(existing);
      }

      return Effect.tryPromise({ try: () => this.admitNewMember(userId), catch: (cause) => cause });
    });

    return this.run(Semaphore.withPermit(this.admissionLock, admit));
  }

  private async admitNewMember(userId: string): Promise<MemberInfo | null> {
    const takenSlots = new Set<number>();

    for (const info of this.members.values()) {
      takenSlots.add(info.slot);
    }

    const slot = allocateSlot(takenSlots, this.kindModule.memberCap ?? ROOM_MEMBER_CAP);

    if (slot === null) {
      return null;
    }

    const displayName = (await loadDisplayName(this.db, userId)) ?? userId;
    const joinedAt = this.now();

    await insertMemberRow(this.db, this.room.id, userId, slot, joinedAt);

    const info: MemberInfo = { slot, displayName, lastSeenAt: null };
    this.members.set(userId, info);

    await this.emitDurableSystem("room.member_joined", {
      userId,
      slot,
      displayName,
    });

    return info;
  }

  // The current name of a Member about to come back online, which their
  // member_online carries to everyone in the Room. Null for anyone else
  // (a newcomer's join already carries a fresh name), and for an unreadable
  // or empty name, so the one the Room knows stands.
  private async nameIfComingOnline(userId: string): Promise<string | null> {
    if (!this.members.has(userId) || this.isUserOnline(userId)) {
      return null;
    }

    const name = await loadDisplayName(this.db, userId);

    return name === "" ? null : name;
  }

  // Short-circuits before the DB count: an existing Member of this Room isn't acquiring a new Membership.
  private async isUnderMembershipCap(userId: string): Promise<boolean> {
    if (this.members.has(userId)) {
      return true;
    }

    const count = await countMembershipsForUser(this.db, userId);

    return count < MEMBERSHIP_CAP;
  }

  private isUserOnline(userId: string): boolean {
    const set = this.connectionsByUser.get(userId);

    return set !== undefined && set.size > 0;
  }

  private trackConnectionForUser(conn: Connection, userId: string): void {
    this.vacateTimers.get(userId)?.();
    this.vacateTimers.delete(userId);

    let set = this.connectionsByUser.get(userId);

    if (set === undefined) {
      set = new Set();
      this.connectionsByUser.set(userId, set);
    }

    set.add(conn.connectionId);
  }

  // The userId to forward into the reducer, or why the connection can't act. Anonymous Spectator → `spectator_cannot_act`; authenticated Spectator → try to promote; Member → pass-through.
  private async resolveSubmittingMember(
    conn: Connection,
  ): Promise<{ ok: true; userId: string } | { ok: false; reason: string }> {
    if (this.spectators.has(conn.connectionId)) {
      if (conn.userId === null) {
        return { ok: false, reason: "spectator_cannot_act" };
      }

      const promoted = await this.tryPromoteSpectator(conn, conn.userId);

      if (!promoted.ok) {
        return { ok: false, reason: promoted.reason };
      }

      return { ok: true, userId: conn.userId };
    }

    // Non-Spectator connection: attach() only tracks Members with a concrete userId. The null check is defensive; if it ever fires, the actor is in an inconsistent state.
    if (conn.userId === null) {
      return { ok: false, reason: "spectator_cannot_act" };
    }

    return { ok: true, userId: conn.userId };
  }

  // Cap re-check matters: a cap-downgrade Spectator who left another Room in a different tab gets promoted here on their next action.
  private async tryPromoteSpectator(conn: Connection, userId: string): Promise<PromoteResult> {
    const underCap = await this.isUnderMembershipCap(userId);

    if (!underCap) {
      return { ok: false, reason: "membership_cap" };
    }

    const allocated = await this.ensureAdmitted(userId);

    if (allocated === null) {
      return { ok: false, reason: "room_full" };
    }

    this.spectators.delete(conn.connectionId);

    const wasOnline = this.isUserOnline(userId);
    this.trackConnectionForUser(conn, userId);

    if (!wasOnline) {
      this.members.set(userId, { ...allocated, lastSeenAt: null });
      await setMemberLastSeen(this.db, this.room.id, userId, null);
      this.emitTransient("room.member_online", {
        userId,
        slot: allocated.slot,
        displayName: allocated.displayName,
      });
    }

    return { ok: true };
  }

  private sendRejection(conn: Connection, intentId: string, reason: string): void {
    conn.send(rejectionEnvelope(intentId, reason, this.nextPosition, this.eventClock));
  }

  private buildSnapshot(conn: Connection, reason?: SpectatorReason): EventEnvelope {
    const members: Array<RoomMember> = [];

    for (const [userId, info] of this.members) {
      members.push({
        userId,
        slot: info.slot,
        displayName: info.displayName,
        online: this.isUserOnline(userId),
        lastSeenAt: info.lastSeenAt,
      });
    }

    const own = conn.userId === null ? undefined : this.members.get(conn.userId);
    const isMember = own !== undefined;

    const payload: RoomSnapshotPayload = {
      members,
      recentEvents: this.recentDurableEvents
        .slice(-SNAPSHOT_EVENT_COUNT)
        .map((ev) => this.redact(ev)),
      spectatorCount: this.spectators.size,
      yourRole: isMember ? "member" : "spectator",
      yourSlot: own?.slot ?? null,
      yourUserId: conn.userId,
    };

    if (reason !== undefined) {
      payload.reason = reason;
    }

    const body = { kind: "room.snapshot", payload, durable: false };

    return serverEvent(body, this.nextPosition, this.eventClock);
  }

  private async emitDurableSystem<TKind extends "room.member_joined" | "room.member_left">(
    kind: TKind,
    payload: SystemEventPayloads[TKind],
  ): Promise<void> {
    const event = serverEvent({ kind, payload, durable: true }, this.nextPosition, this.eventClock);

    this.nextPosition += 1;

    await this.persistAndPrune(event);
    this.pushRecentDurable(event);
    this.broadcast(event);
  }

  private emitTransient<
    TKind extends "room.member_online" | "room.member_offline" | "room.member_renamed",
  >(kind: TKind, payload: SystemEventPayloads[TKind]): void {
    // Transient events use `nextPosition` as a marker for "the state up to
    // here"; they do not consume a durable slot. This matches the slice-01
    // `room.intent_rejected` and `room.snapshot` patterns.
    this.broadcast(
      serverEvent({ kind, payload, durable: false }, this.nextPosition, this.eventClock),
    );
  }

  private pushRecentDurable(ev: EventEnvelope): void {
    this.recentDurableEvents.push(ev);

    if (this.recentDurableEvents.length > SNAPSHOT_EVENT_COUNT) {
      this.recentDurableEvents = this.recentDurableEvents.slice(-SNAPSHOT_EVENT_COUNT);
    }
  }

  // A lock rather than `Effect.cached`: a failed rehydrate must be retried
  // on the next call, and `cached` would memoise the failure.
  private ensureRehydrated(): Promise<void> {
    const rehydrate = Effect.suspend(() =>
      this.rehydrated
        ? Effect.void
        : Effect.tryPromise({ try: () => this.runRehydrate(), catch: (cause) => cause }),
    );

    return this.run(Semaphore.withPermit(this.rehydrateLock, rehydrate));
  }

  private async runRehydrate(): Promise<void> {
    const { log, members } = await rehydrateRoom(this.db, this.room);
    const replayed = replayLog(this.reducer, this.state, log);
    const { state, durableEvents, nextPosition } = replayed;

    this.state = state;
    this.closed = replayed.closed;
    this.finished = replayed.finished;
    this.recentDurableEvents = durableEvents.slice(-SNAPSHOT_EVENT_COUNT);
    this.nextPosition = nextPosition;

    this.members.clear();

    for (const [userId, info] of members) {
      this.members.set(userId, info);
    }

    this.rehydrated = true;
  }

  private async persistAndPrune(ev: EventEnvelope): Promise<void> {
    await persistAndPruneEvent(this.db, this.room.id, this.kindModule.kind, ev);
    this.metrics.eventRecorded(ev.kind);
  }

  private broadcast(ev: EventEnvelope): void {
    // Per-kind toggle: some transient broadcasts (e.g. `chat.typing`) are
    // not meaningful to Spectators and the protocol opts them out.
    const allowSpectators = isEventKind(ev.kind) ? broadcastToSpectators[ev.kind] : true;
    const wire = this.redact(ev);

    for (const [connId, conn] of this.connections) {
      if (!allowSpectators && this.spectators.has(connId)) {
        continue;
      }

      conn.send(wire);
    }
  }

  private redact(ev: EventEnvelope): EventEnvelope {
    return this.reducer.redact?.(ev) ?? ev;
  }
}

function rejected(reason: string): IntentOutcome {
  return { outcome: "rejected", reason };
}
