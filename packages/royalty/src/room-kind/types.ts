import type { EventEnvelope, IntentEnvelope } from "@projects/room-protocol/envelope";
import type { RoomClosedPayload, RoomNextPayload } from "@projects/room-protocol/room-intents";
import type { ReducerContext, ReducerResult } from "@projects/room-protocol/room-kind";
import type {
  BotTickPayload,
  ClaimSeatPayload,
  CloseRoomPayload,
  GameEndedPayload,
  GameStartedPayload,
  HandPlayedPayload,
  PassedPayload,
  PassPayload,
  PlayAgainPayload,
  PlayHandPayload,
  ReleaseSeatPayload,
  SeatChangedPayload,
  StartedPayload,
  StartPayload,
  TributeAskedPayload,
  TributeAskPayload,
  TributeHitPayload,
  TributeMissPayload,
  TributeReturnedPayload,
  TributeReturnPayload,
  TributeStartedPayload,
  VacatePayload,
} from "@projects/room-protocol/royalty";

import type { Card, GameState } from "../engine";
import type { Occupancy, Rotation } from "../seat-occupancy";
import type { TributeBundle, TributeRole } from "../tribute/tribute-bundle";
import type { PlayLog } from "./play-log";
import type { SessionTally } from "./session-tally";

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
  | Intent<"royalty.tribute_ask", TributeAskPayload>
  | Intent<"royalty.tribute_return", TributeReturnPayload>
  | Intent<"royalty.vacate", VacatePayload>
  | Intent<"royalty.close_room", CloseRoomPayload>
  | Intent<"royalty.play_again", PlayAgainPayload>;

export type RoyaltyGameStartedEvent = Event<"royalty.game_started", GameStartedPayload>;

type RoyaltyHandPlayedEvent = Event<"royalty.hand_played", HandPlayedPayload>;

type RoyaltyPassedEvent = Event<"royalty.passed", PassedPayload>;

type RoyaltyGameEndedEvent = Event<"royalty.game_ended", GameEndedPayload>;

type RoyaltyStartedEvent = Event<"royalty.started", StartedPayload>;

export type RoyaltySeatChangedEvent = Event<"royalty.seat_changed", SeatChangedPayload>;

export type RoyaltyTributeStartedEvent = Event<"royalty.tribute_started", TributeStartedPayload>;

type RoyaltyTributeAskedEvent = Event<"royalty.tribute_asked", TributeAskedPayload>;

type RoyaltyTributeHitEvent = Event<"royalty.tribute_hit", TributeHitPayload>;

type RoyaltyTributeMissEvent = Event<"royalty.tribute_miss", TributeMissPayload>;

type RoyaltyTributeReturnedEvent = Event<"royalty.tribute_returned", TributeReturnedPayload>;

type RoomClosedEvent = Event<"room.closed", RoomClosedPayload>;

type RoomNextEvent = Event<"room.next", RoomNextPayload>;

export type RoyaltyEvent =
  | RoomClosedEvent
  | RoomNextEvent
  | RoyaltyTributeStartedEvent
  | RoyaltyTributeAskedEvent
  | RoyaltyTributeHitEvent
  | RoyaltyTributeMissEvent
  | RoyaltyTributeReturnedEvent
  | RoyaltyGameStartedEvent
  | RoyaltyHandPlayedEvent
  | RoyaltyPassedEvent
  | RoyaltyGameEndedEvent
  | RoyaltyStartedEvent
  | RoyaltySeatChangedEvent;

// One ask in a tribute, in the order asked; `role` says whose tribute.
type TributeAttempt = { role: TributeRole; card: Card; hit: boolean };

// The tribute between the last Game (`game`, finished) and the next, dealt
// from `bundle.freshSeed`. `attempts` keeps the asks in order for the Table.
export type RoomTribute = { bundle: TributeBundle; attempts: ReadonlyArray<TributeAttempt> };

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
  // Set from the deal after a finished Game until the next Game starts.
  tribute: RoomTribute | null;
  // The current Game as it happened, for analytics and the Game archive.
  playLog: PlayLog;
  // Who created the Room (`createdBy`: a Member, or the founding guest on
  // the rooms-worker). Only they may close it.
  host: string;
  // Closed by the host: nothing more is played, and every viewer sees the
  // session summary.
  closed: boolean;
  // The Room the host opened after closing this one (Play again): its slug,
  // set once. Every viewer can follow them there.
  nextRoom: string | null;
  // Every finished Game's titles per Player, for the session summary.
  session: SessionTally;
};

export type RoyaltyResult = ReducerResult<RoyaltyState, RoyaltyEvent>;

// Durable by default; `from` is the Player who acted, or null for the Room.
export function eventBase(
  ctx: ReducerContext,
  from: string | null,
): Omit<EventEnvelope, "kind" | "payload"> {
  return { id: ctx.nextEventId(), ts: ctx.now(), position: 0, from, durable: true };
}
