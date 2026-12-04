import type { LibSQLDatabase } from "drizzle-orm/libsql";

import type * as authSchema from "@projects/db/schema/auth";
import type * as roomSchema from "@projects/db/schema/room";
import type { EventEnvelope, IntentEnvelope } from "@projects/room-protocol/envelope";
import type { KnownEvent, KnownIntent } from "@projects/room-protocol/kinds";

import type { RoyaltySignal } from "./royalty-signals";

// The drizzle client shape the room server talks to: the app's real schema
// (auth + room tables). Both `@projects/db`'s singleton and the per-test temp
// databases are built from exactly these schema modules.
export type RoomServerDb = LibSQLDatabase<typeof authSchema & typeof roomSchema>;

export type RoomKind = "chat" | "royalty" | "tictactoe";

export type RoomRow = {
  id: string;
  slug: string;
  kind: RoomKind;
  name: string | null;
  createdBy: string;
  createdAt: number;
};

// `userId: null` is a cookie-less Spectator. Slot ownership is decided by
// the actor (presence of a `room_member` row), not by this shape. `userId`
// is mutable so the actor can demote a Member whose session is lost mid-
// connection (set it to `null`) without closing the WS — the connection
// keeps reading messages as a Spectator until the User re-authenticates on
// a fresh WS handshake.
export type AuthRevalidator = () => Promise<{ userId: string } | null>;

export type Connection = {
  readonly connectionId: string;
  userId: string | null;
  readonly send: (event: EventEnvelope) => void;
  readonly close: (code: number, reason: string) => void;
  // Re-checks the original handshake cookie against better-auth on every
  // intent (cached ~60s per conn). Returns the live `userId` if the session
  // is still valid, `null` if it was revoked/expired. Omitted in tests that
  // do not exercise the demotion path; the actor treats an undefined
  // revalidator as "auth never expires on this conn".
  readonly revalidateAuth?: AuthRevalidator | undefined;
};

export type ReducerContext = {
  now: () => number;
  nextEventId: () => string;
  fromUserId: string;
};

// Game lifecycle a kind reports so the Room can count games without knowing
// the rules. `outcome` must come from a small fixed set (it becomes a metric
// label), e.g. "x_won" | "o_won" | "draw" for tic-tac-toe.
export type GameSignal =
  | { kind: "game_started" }
  | { kind: "game_finished"; outcome: string; moves: number; durationMs: number }
  | RoyaltySignal;

export type ReducerResult<TState, TEvent> =
  | { ok: true; state: TState; emit: Array<TEvent>; signals?: Array<GameSignal> }
  | { ok: false; reason: string };

// A kind's per-recipient view of its state (e.g. the Royalty Table), which
// the actor wraps in a transient event and sends on attach and after every
// state change. `viewerUserId` is null for an anonymous Spectator.
export type RoomView = { kind: string; payload: unknown };

export interface RoomReducer<TIntent extends IntentEnvelope, TEvent extends EventEnvelope, TState> {
  readonly kind: RoomKind;
  initialState(room: RoomRow): TState;
  // Durable events arrive validated against the protocol, oldest first.
  rehydrate(state: TState, durableEvents: ReadonlyArray<KnownEvent>): TState;
  handle(state: TState, intent: TIntent, ctx: ReducerContext): ReducerResult<TState, TEvent>;
  view?(state: TState, viewerUserId: string | null): RoomView | null;
  // Strips server-only fields from an event before any client sees it. The
  // persisted copy keeps them, so rehydration still has them.
  redact?(event: EventEnvelope): EventEnvelope;
  // How many Members the Room admits; past it, signed-in Users attach as
  // Spectators. Defaults to `ROOM_MEMBER_CAP` (4).
  readonly memberCap?: number;
  // For kinds with Seats: the system intent that frees a Player gone past
  // `VACATE_GRACE_MS`. Kinds without it start no grace.
  readonly vacateIntent?: (userId: string, intentId: string) => TIntent;
}

export type DriverContext = { random: () => number; nextIntentId: () => string };

export type DriverTick<TIntent> = { delayMs: number; intent: TIntent };

// Decides the next synthetic intent a Room should feed itself (e.g. a bot's
// move) and how long to wait first. Pure: the actor owns the timer.
export type RoomDriver<TState, TIntent> = {
  next(state: TState, ctx: DriverContext): DriverTick<TIntent> | null;
};

// Every intent a host hands to a reducer. `room.leave` is the host's own.
export type ActorIntent = Exclude<KnownIntent, { kind: "room.leave" }>;

// A kind's reducer typed only at the envelope level, as the hosts hold it.
export type KindReducer<TState> = RoomReducer<ActorIntent, EventEnvelope, TState>;

// The hosts are kind-agnostic: they hold whichever kind's reducer (and
// driver) the Room's kind picks, typed at `unknown` state.
export type ActorReducer = KindReducer<unknown>;

export type ActorDriver = RoomDriver<unknown, ActorIntent>;
