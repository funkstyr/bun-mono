import type { EventEnvelope, IntentEnvelope } from "@projects/room-protocol/envelope";
import type {
  BotTickPayload,
  ClaimSeatPayload,
  GameEndedPayload,
  GameStartedPayload,
  HandPlayedPayload,
  PassedPayload,
  PassPayload,
  PlayHandPayload,
  ReleaseSeatPayload,
  SeatChangedPayload,
  StartedPayload,
  StartPayload,
  VacatePayload,
} from "@projects/room-protocol/royalty";
import type { GameState } from "@projects/royalty/engine";
import type { Occupancy, Rotation } from "@projects/royalty/seat-occupancy";

import type { PlayLog } from "./royalty-play-log";
import type { ReducerContext, ReducerResult } from "./types";

type Intent<K extends string, P> = IntentEnvelope & { kind: K; payload: P };

type Event<K extends string, P> = EventEnvelope & { kind: K; payload: P };

export type RoyaltyBotTickIntent = Intent<"royalty.bot_tick", BotTickPayload>;

export type RoyaltyIntent =
  | RoyaltyBotTickIntent
  | Intent<"royalty.claim_seat", ClaimSeatPayload>
  | Intent<"royalty.release_seat", ReleaseSeatPayload>
  | Intent<"royalty.start", StartPayload>
  | Intent<"royalty.play_hand", PlayHandPayload>
  | Intent<"royalty.pass", PassPayload>
  | Intent<"royalty.vacate", VacatePayload>;

export type RoyaltyGameStartedEvent = Event<"royalty.game_started", GameStartedPayload>;

export type RoyaltyHandPlayedEvent = Event<"royalty.hand_played", HandPlayedPayload>;

export type RoyaltyPassedEvent = Event<"royalty.passed", PassedPayload>;

export type RoyaltyGameEndedEvent = Event<"royalty.game_ended", GameEndedPayload>;

export type RoyaltyStartedEvent = Event<"royalty.started", StartedPayload>;

export type RoyaltySeatChangedEvent = Event<"royalty.seat_changed", SeatChangedPayload>;

export type RoyaltyEvent =
  | RoyaltyGameStartedEvent
  | RoyaltyHandPlayedEvent
  | RoyaltyPassedEvent
  | RoyaltyGameEndedEvent
  | RoyaltyStartedEvent
  | RoyaltySeatChangedEvent;

// `game` is the current Game, or the last one once it is decided (it stays
// until the next deal so the King can lead it). `gameNumber` counts deals.
// A Room opens in a lobby (`started` false) so Players can sit before the
// first deal; `queue` holds Players waiting for a Seat at the next deal.
// `rotation` is the last Rotation and the Game it was dealt for.
export type RoyaltyState = {
  occupancy: Occupancy;
  queue: ReadonlyArray<string>;
  started: boolean;
  gameNumber: number;
  game: GameState | null;
  rotation: (Rotation & { gameNumber: number }) | null;
  // The current Game as it happened, for analytics and the Game archive.
  playLog: PlayLog;
};

export type RoyaltyResult = ReducerResult<RoyaltyState, RoyaltyEvent>;

// Durable by default; `from` is the Player who acted, or null for the Room.
export function eventBase(
  ctx: ReducerContext,
  from: string | null,
): Omit<EventEnvelope, "kind" | "payload"> {
  return { id: ctx.nextEventId(), ts: ctx.now(), position: 0, from, durable: true };
}
