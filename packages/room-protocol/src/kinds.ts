import { type } from "arktype";

import { sendMessagePayload, messageSentPayload, typingPingPayload, typingPayload } from "./chat";
import { eventEnvelope, intentEnvelope } from "./envelope";
import type { EventEnvelope } from "./envelope";
import {
  memberJoinedPayload,
  memberLeftPayload,
  memberOfflinePayload,
  memberOnlinePayload,
  memberRenamedPayload,
} from "./member-events";
import { leaveRoomPayload, roomClosedPayload, roomNextPayload } from "./room-intents";
import {
  botTickPayload,
  claimSeatPayload,
  closeRoomPayload,
  gameEndedPayload,
  gameStartedPayload,
  handPlayedPayload,
  passedPayload,
  passPayload,
  playAgainPayload,
  playHandPayload,
  releaseSeatPayload,
  seatChangedPayload,
  startedPayload,
  startPayload,
  stateSnapshotPayload,
  tributeAskedPayload,
  tributeAskPayload,
  tributeHitPayload,
  tributeMissPayload,
  tributeReturnedPayload,
  tributeReturnPayload,
  tributeStartedPayload,
  vacatePayload,
} from "./royalty";
import { intentRejectedPayload, roomSnapshotPayload } from "./system";
import {
  gameStartedPayload as tictactoeGameStartedPayload,
  movedPayload,
  movePayload,
  rematchPayload,
  stateSnapshotPayload as tictactoeStateSnapshotPayload,
} from "./tictactoe";

// One full-envelope schema per registered kind. Each pins `kind` to its
// literal and swaps the envelope's opaque `payload` for the kind's payload
// schema, so a parse yields a discriminated union keyed on `kind`.
const intentSchemas = {
  "chat.send_message": intentEnvelope.and({
    kind: "'chat.send_message'",
    payload: sendMessagePayload,
  }),
  "chat.typing_ping": intentEnvelope.and({
    kind: "'chat.typing_ping'",
    payload: typingPingPayload,
  }),
  "room.leave": intentEnvelope.and({ kind: "'room.leave'", payload: leaveRoomPayload }),
  "royalty.bot_tick": intentEnvelope.and({
    kind: "'royalty.bot_tick'",
    payload: botTickPayload,
  }),
  "royalty.claim_seat": intentEnvelope.and({
    kind: "'royalty.claim_seat'",
    payload: claimSeatPayload,
  }),
  "royalty.release_seat": intentEnvelope.and({
    kind: "'royalty.release_seat'",
    payload: releaseSeatPayload,
  }),
  "royalty.start": intentEnvelope.and({ kind: "'royalty.start'", payload: startPayload }),
  "royalty.play_hand": intentEnvelope.and({
    kind: "'royalty.play_hand'",
    payload: playHandPayload,
  }),
  "royalty.pass": intentEnvelope.and({ kind: "'royalty.pass'", payload: passPayload }),
  "royalty.tribute_ask": intentEnvelope.and({
    kind: "'royalty.tribute_ask'",
    payload: tributeAskPayload,
  }),
  "royalty.tribute_return": intentEnvelope.and({
    kind: "'royalty.tribute_return'",
    payload: tributeReturnPayload,
  }),
  "royalty.vacate": intentEnvelope.and({ kind: "'royalty.vacate'", payload: vacatePayload }),
  "royalty.close_room": intentEnvelope.and({
    kind: "'royalty.close_room'",
    payload: closeRoomPayload,
  }),
  "royalty.play_again": intentEnvelope.and({
    kind: "'royalty.play_again'",
    payload: playAgainPayload,
  }),
  "tictactoe.move": intentEnvelope.and({ kind: "'tictactoe.move'", payload: movePayload }),
  "tictactoe.rematch": intentEnvelope.and({
    kind: "'tictactoe.rematch'",
    payload: rematchPayload,
  }),
};

const eventSchemas = {
  "chat.message_sent": eventEnvelope.and({
    kind: "'chat.message_sent'",
    payload: messageSentPayload,
  }),
  "chat.typing": eventEnvelope.and({ kind: "'chat.typing'", payload: typingPayload }),
  "room.snapshot": eventEnvelope.and({ kind: "'room.snapshot'", payload: roomSnapshotPayload }),
  "room.intent_rejected": eventEnvelope.and({
    kind: "'room.intent_rejected'",
    payload: intentRejectedPayload,
  }),
  "room.member_joined": eventEnvelope.and({
    kind: "'room.member_joined'",
    payload: memberJoinedPayload,
  }),
  "room.member_left": eventEnvelope.and({ kind: "'room.member_left'", payload: memberLeftPayload }),
  "room.closed": eventEnvelope.and({ kind: "'room.closed'", payload: roomClosedPayload }),
  "room.next": eventEnvelope.and({ kind: "'room.next'", payload: roomNextPayload }),
  "room.member_online": eventEnvelope.and({
    kind: "'room.member_online'",
    payload: memberOnlinePayload,
  }),
  "room.member_offline": eventEnvelope.and({
    kind: "'room.member_offline'",
    payload: memberOfflinePayload,
  }),
  "room.member_renamed": eventEnvelope.and({
    kind: "'room.member_renamed'",
    payload: memberRenamedPayload,
  }),
  "royalty.state_snapshot": eventEnvelope.and({
    kind: "'royalty.state_snapshot'",
    payload: stateSnapshotPayload,
  }),
  "royalty.game_started": eventEnvelope.and({
    kind: "'royalty.game_started'",
    payload: gameStartedPayload,
  }),
  "royalty.hand_played": eventEnvelope.and({
    kind: "'royalty.hand_played'",
    payload: handPlayedPayload,
  }),
  "royalty.passed": eventEnvelope.and({ kind: "'royalty.passed'", payload: passedPayload }),
  "royalty.game_ended": eventEnvelope.and({
    kind: "'royalty.game_ended'",
    payload: gameEndedPayload,
  }),
  "royalty.started": eventEnvelope.and({ kind: "'royalty.started'", payload: startedPayload }),
  "royalty.seat_changed": eventEnvelope.and({
    kind: "'royalty.seat_changed'",
    payload: seatChangedPayload,
  }),
  "royalty.tribute_started": eventEnvelope.and({
    kind: "'royalty.tribute_started'",
    payload: tributeStartedPayload,
  }),
  "royalty.tribute_asked": eventEnvelope.and({
    kind: "'royalty.tribute_asked'",
    payload: tributeAskedPayload,
  }),
  "royalty.tribute_hit": eventEnvelope.and({
    kind: "'royalty.tribute_hit'",
    payload: tributeHitPayload,
  }),
  "royalty.tribute_miss": eventEnvelope.and({
    kind: "'royalty.tribute_miss'",
    payload: tributeMissPayload,
  }),
  "royalty.tribute_returned": eventEnvelope.and({
    kind: "'royalty.tribute_returned'",
    payload: tributeReturnedPayload,
  }),
  "tictactoe.state_snapshot": eventEnvelope.and({
    kind: "'tictactoe.state_snapshot'",
    payload: tictactoeStateSnapshotPayload,
  }),
  "tictactoe.game_started": eventEnvelope.and({
    kind: "'tictactoe.game_started'",
    payload: tictactoeGameStartedPayload,
  }),
  "tictactoe.moved": eventEnvelope.and({ kind: "'tictactoe.moved'", payload: movedPayload }),
};

export type IntentKind = keyof typeof intentSchemas;

export type EventKind = keyof typeof eventSchemas;

// Unions of every kind's parsed shape. Types only: no union schema is built,
// since every decode looks up its kind's own schema.
export type KnownIntent = (typeof intentSchemas)[IntentKind]["infer"];

export type KnownEvent = (typeof eventSchemas)[EventKind]["infer"];

export const durable: Record<EventKind, boolean> = {
  "chat.message_sent": true,
  "chat.typing": false,
  "room.snapshot": false,
  "room.intent_rejected": false,
  "room.member_joined": true,
  "room.member_left": true,
  "room.closed": true,
  "room.next": true,
  "room.member_online": false,
  "room.member_offline": false,
  "room.member_renamed": false,
  "royalty.state_snapshot": false,
  "royalty.game_started": true,
  "royalty.hand_played": true,
  "royalty.passed": true,
  "royalty.game_ended": true,
  "royalty.started": true,
  "royalty.seat_changed": true,
  "royalty.tribute_started": true,
  "royalty.tribute_asked": true,
  "royalty.tribute_hit": true,
  "royalty.tribute_miss": true,
  "royalty.tribute_returned": true,
  "tictactoe.state_snapshot": false,
  "tictactoe.game_started": true,
  "tictactoe.moved": true,
};

// Per-kind toggle for whether an event reaches Spectator connections. Default
// is true; transient broadcasts that are only meaningful between active
// participants (e.g. `chat.typing`) opt out by setting this to false. Checked
// in the Room actor's broadcast path.
export const broadcastToSpectators: Record<EventKind, boolean> = {
  "chat.message_sent": true,
  "chat.typing": false,
  "room.snapshot": true,
  "room.intent_rejected": true,
  "room.member_joined": true,
  "room.member_left": true,
  "room.closed": true,
  "room.next": true,
  "room.member_online": true,
  "room.member_offline": true,
  "room.member_renamed": true,
  "royalty.state_snapshot": true,
  "royalty.game_started": true,
  "royalty.hand_played": true,
  "royalty.passed": true,
  "royalty.game_ended": true,
  "royalty.started": true,
  "royalty.seat_changed": true,
  "royalty.tribute_started": true,
  "royalty.tribute_asked": true,
  "royalty.tribute_hit": true,
  "royalty.tribute_miss": true,
  "royalty.tribute_returned": true,
  "tictactoe.state_snapshot": true,
  "tictactoe.game_started": true,
  "tictactoe.moved": true,
};

// Intents only the server may submit (into its own actors). The WS boundary
// rejects these from clients, so a client can't forge a bot's move.
export const systemOnlyIntent: Record<IntentKind, boolean> = {
  "chat.send_message": false,
  "chat.typing_ping": false,
  "room.leave": false,
  "royalty.bot_tick": true,
  "royalty.claim_seat": false,
  "royalty.release_seat": false,
  "royalty.start": false,
  "royalty.play_hand": false,
  "royalty.pass": false,
  "royalty.tribute_ask": false,
  "royalty.tribute_return": false,
  "royalty.vacate": true,
  "royalty.close_room": false,
  "royalty.play_again": false,
  "tictactoe.move": false,
  "tictactoe.rematch": false,
};

// The Room an intent sends a closed Room's viewers to (Play again's next
// Room), or null. It is the one intent a closed Room still takes, and hosts
// check the slug names a Room the sender created before the reducer sees it.
export function nextRoomSlugOf(intent: KnownIntent): string | null {
  return intent.kind === "royalty.play_again" ? intent.payload.nextSlug : null;
}

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

// A rejected intent still echoes back the `intentId` it carried (when one
// was readable) so the client can match the rejection to its pending send.
export type IntentDecodeResult =
  | { ok: true; value: KnownIntent }
  | { ok: false; error: string; intentId: string };

export function isIntentKind(kind: string): kind is IntentKind {
  return Object.hasOwn(intentSchemas, kind);
}

export function isEventKind(kind: string): kind is EventKind {
  return Object.hasOwn(eventSchemas, kind);
}

const wireJson = type("string.json.parse");

const intentIdProbe = type({ intentId: "string" });

// Decodes one raw WebSocket frame into a registered intent. This is the
// wire boundary: JSON decoding, envelope shape, kind registry and payload
// schema are all checked here so callers only ever see a `KnownIntent`.
export function decodeIntent(raw: string): IntentDecodeResult {
  const json = wireJson(raw);

  if (json instanceof type.errors) {
    return { ok: false, error: "invalid_json", intentId: "" };
  }

  const probe = intentIdProbe(json);
  const intentId = probe instanceof type.errors ? "" : probe.intentId;

  const envelope = intentEnvelope(json);

  if (envelope instanceof type.errors) {
    return { ok: false, error: envelope.summary, intentId };
  }

  if (!isIntentKind(envelope.kind)) {
    return { ok: false, error: `unknown_intent_kind:${envelope.kind}`, intentId };
  }

  const intent = intentSchemas[envelope.kind](json);

  if (intent instanceof type.errors) {
    return { ok: false, error: intent.summary, intentId };
  }

  return { ok: true, value: intent };
}

// Narrows an event envelope to a registered kind with a valid payload. The
// envelope's own shape is already checked (by `decodeEvent`, or by the caller
// building it from trusted columns); only `kind` and `payload` are open here.
export function parseKnownEvent(envelope: EventEnvelope): ParseResult<KnownEvent> {
  if (!isEventKind(envelope.kind)) {
    return { ok: false, error: `unknown_event_kind:${envelope.kind}` };
  }

  const event = eventSchemas[envelope.kind](envelope);

  if (event instanceof type.errors) {
    return { ok: false, error: event.summary };
  }

  return { ok: true, value: event };
}

// Decodes one raw WebSocket frame into a registered event (client side of
// the same wire boundary as `decodeIntent`).
export function decodeEvent(raw: string): ParseResult<KnownEvent> {
  const json = wireJson(raw);

  if (json instanceof type.errors) {
    return { ok: false, error: "invalid_json" };
  }

  const envelope = eventEnvelope(json);

  if (envelope instanceof type.errors) {
    return { ok: false, error: envelope.summary };
  }

  return parseKnownEvent(envelope);
}
