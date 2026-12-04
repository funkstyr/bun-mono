import type { Attributes, Meter } from "@opentelemetry/api";

import type { EventEnvelope, IntentEnvelope } from "./envelope";
import type { KnownEvent, KnownIntent } from "./kinds";

// The contract between a Room kind and the hosts that run it (the Bun
// RoomActor and the rooms-worker's Durable Object). A kind is a
// `RoomKindModule`: its reducer plus the few rules a host needs from it.
// Types only (and the kind list): no host or game code lives here, so game
// packages can implement it without depending on a host.

// Every Room kind. The kind is also the protocol version (ADR-0007): an
// incompatible change becomes a new kind. The db schema and the create-Room
// API take their kind type from here.
export const ROOM_KINDS = ["chat", "royalty", "tictactoe"] as const;

export type RoomKind = (typeof ROOM_KINDS)[number];

export function isRoomKind(value: string): value is RoomKind {
  return ROOM_KINDS.some((kind) => kind === value);
}

export type RoomRow = {
  id: string;
  slug: string;
  kind: RoomKind;
  name: string | null;
  createdBy: string;
  createdAt: number;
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
  | { kind: "game_finished"; outcome: string; moves: number; durationMs: number };

// A kind's own analytics signal, namespaced by its kind (`royalty.move`).
// Hosts pass it to the kind's `metrics` hook and to any signal sink; only
// code that knows the kind looks inside.
export type KindSignal = { readonly kind: `${string}.${string}` };

export type RoomSignal = GameSignal | KindSignal;

export type ReducerResult<TState, TEvent> =
  | { ok: true; state: TState; emit: Array<TEvent>; signals?: Array<RoomSignal> }
  | { ok: false; reason: string };

// A kind's per-recipient view of its state (e.g. the Royalty Table), which
// the host wraps in a transient event and sends on attach and after every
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
}

export type DriverContext = { random: () => number; nextIntentId: () => string };

export type DriverTick<TIntent> = { delayMs: number; intent: TIntent };

// Decides the next synthetic intent a Room should feed itself (e.g. a bot's
// move) and how long to wait first. Pure: the host owns the timer.
export type RoomDriver<TState, TIntent> = {
  next(state: TState, ctx: DriverContext): DriverTick<TIntent> | null;
};

// Every intent a host hands to a reducer. `room.leave` is the host's own.
export type ActorIntent = Exclude<KnownIntent, { kind: "room.leave" }>;

// A kind's reducer typed only at the envelope level, as the hosts hold it.
export type KindReducer<TState> = RoomReducer<ActorIntent, EventEnvelope, TState>;

// How full a table with Seats is, as the Lobby shows it: human Seats out of
// four, and Players queued behind them. Counts only, never who.
export type SeatFill = { humanSeats: number; queued: number };

// A Player holding a Seat, and the Seat's name at the table ("North").
export type SeatHolder = { userId: string; seat: number; name: string };

// A per-Member budget shared by a set of intents: together they may be sent
// `count` times in any rolling `windowMs`; past it, each is refused with
// `reason`, which also names the budget. Only a connection's intents count:
// a Room's own (bot ticks, vacates) never do.
export type RateLimit = {
  readonly intentKinds: ReadonlyArray<ActorIntent["kind"]>;
  readonly count: number;
  readonly windowMs: number;
  readonly reason: string;
};

// Per-Member throttles a host applies around the reducer, so the reducer
// stays pure.
export type IntentPolicy = {
  // Send budgets (chat messages; Royalty's game actions and tribute). An
  // intent belongs to at most one.
  readonly rateLimits?: ReadonlyArray<RateLimit>;
  // A transient event broadcast at most once per `ms` per sender (chat
  // typing); the extras are dropped silently.
  readonly debounced?: { eventKind: string; ms: number };
};

// Records a kind's own signals as metrics, labelled with `labels` (the
// Room kind).
export type KindMetrics = (signal: KindSignal, labels: Attributes) => void;

// One Room kind, as both hosts run it. Only `kind` and `reducer` are
// required; the rest are rules some kinds have.
export type RoomKindModule<TState = unknown> = {
  readonly kind: RoomKind;
  readonly reducer: KindReducer<TState>;
  // Feeds the Room synthetic intents (Royalty's bots) while anyone is
  // connected.
  readonly driver?: RoomDriver<TState, ActorIntent>;
  // How many Members the Room admits (Bun host); past it, signed-in Users
  // attach as Spectators. Defaults to `ROOM_MEMBER_CAP`.
  readonly memberCap?: number;
  // For kinds with Seats: the system intent that frees a Player gone past
  // `VACATE_GRACE_MS`, or who left the Room. Kinds without it start no grace.
  vacate?(userId: string, intentId: string): ActorIntent;
  // Whether a game still has a Seat for a newcomer, which keeps a public
  // Room listed in the Lobby (rooms-worker).
  hasOpenSeat?(state: TState): boolean;
  // For tables with Seats and a queue: how full it is, and the most Players
  // its queue holds. Such a table stays listed while anyone is connected and
  // its queue has room.
  readonly table?: { fill(state: TState): SeatFill; readonly queueCap: number };
  // For kinds with Seats: the Players holding one now. Guest Rooms
  // (rooms-worker) let only these send chat, and name them by their Seat.
  seatHolders?(state: TState): ReadonlyArray<SeatHolder>;
  readonly intentPolicy?: IntentPolicy;
  // Builds the kind's own instruments on `meter` (once per Room).
  metrics?(meter: Meter): KindMetrics;
};
