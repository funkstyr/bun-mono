import { type } from "arktype";

import { sendMessagePayload, messageSentPayload, typingPingPayload, typingPayload } from "./chat";
import { eventEnvelope, intentEnvelope } from "./envelope";
import type { EventEnvelope } from "./envelope";
import {
  memberJoinedPayload,
  memberLeftPayload,
  memberOfflinePayload,
  memberOnlinePayload,
} from "./member-events";
import { leaveRoomPayload } from "./room-intents";
import {
  botTickPayload,
  claimSeatPayload,
  gameEndedPayload,
  gameStartedPayload,
  handPlayedPayload,
  passedPayload,
  passPayload,
  playHandPayload,
  releaseSeatPayload,
  seatChangedPayload,
  startedPayload,
  startPayload,
  stateSnapshotPayload,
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

// Builds a schema the first time it's used, then reuses it. arktype does
// real work per schema; the Cloudflare rooms-worker has a startup CPU limit,
// so kinds are built on first decode instead of at import.
function lazy<T>(build: () => T): () => T {
  let built: T | undefined;

  return () => {
    built ??= build();

    return built;
  };
}

// One full-envelope schema per registered kind. Each pins `kind` to its
// literal and swaps the envelope's opaque `payload` for the kind's payload
// schema, so a parse yields a discriminated union keyed on `kind`.
const intentSchemas = {
  "chat.send_message": lazy(() =>
    intentEnvelope.and({
      kind: "'chat.send_message'",
      payload: sendMessagePayload,
    }),
  ),
  "chat.typing_ping": lazy(() =>
    intentEnvelope.and({
      kind: "'chat.typing_ping'",
      payload: typingPingPayload,
    }),
  ),
  "room.leave": lazy(() => intentEnvelope.and({ kind: "'room.leave'", payload: leaveRoomPayload })),
  "royalty.bot_tick": lazy(() =>
    intentEnvelope.and({
      kind: "'royalty.bot_tick'",
      payload: botTickPayload,
    }),
  ),
  "royalty.claim_seat": lazy(() =>
    intentEnvelope.and({ kind: "'royalty.claim_seat'", payload: claimSeatPayload }),
  ),
  "royalty.release_seat": lazy(() =>
    intentEnvelope.and({ kind: "'royalty.release_seat'", payload: releaseSeatPayload }),
  ),
  "royalty.start": lazy(() =>
    intentEnvelope.and({ kind: "'royalty.start'", payload: startPayload }),
  ),
  "royalty.play_hand": lazy(() =>
    intentEnvelope.and({ kind: "'royalty.play_hand'", payload: playHandPayload }),
  ),
  "royalty.pass": lazy(() => intentEnvelope.and({ kind: "'royalty.pass'", payload: passPayload })),
  "royalty.vacate": lazy(() =>
    intentEnvelope.and({ kind: "'royalty.vacate'", payload: vacatePayload }),
  ),
  "tictactoe.move": lazy(() =>
    intentEnvelope.and({ kind: "'tictactoe.move'", payload: movePayload }),
  ),
  "tictactoe.rematch": lazy(() =>
    intentEnvelope.and({
      kind: "'tictactoe.rematch'",
      payload: rematchPayload,
    }),
  ),
};

const eventSchemas = {
  "chat.message_sent": lazy(() =>
    eventEnvelope.and({
      kind: "'chat.message_sent'",
      payload: messageSentPayload,
    }),
  ),
  "chat.typing": lazy(() => eventEnvelope.and({ kind: "'chat.typing'", payload: typingPayload })),
  "room.snapshot": lazy(() =>
    eventEnvelope.and({ kind: "'room.snapshot'", payload: roomSnapshotPayload }),
  ),
  "room.intent_rejected": lazy(() =>
    eventEnvelope.and({
      kind: "'room.intent_rejected'",
      payload: intentRejectedPayload,
    }),
  ),
  "room.member_joined": lazy(() =>
    eventEnvelope.and({
      kind: "'room.member_joined'",
      payload: memberJoinedPayload,
    }),
  ),
  "room.member_left": lazy(() =>
    eventEnvelope.and({ kind: "'room.member_left'", payload: memberLeftPayload }),
  ),
  "room.member_online": lazy(() =>
    eventEnvelope.and({
      kind: "'room.member_online'",
      payload: memberOnlinePayload,
    }),
  ),
  "room.member_offline": lazy(() =>
    eventEnvelope.and({
      kind: "'room.member_offline'",
      payload: memberOfflinePayload,
    }),
  ),
  "royalty.state_snapshot": lazy(() =>
    eventEnvelope.and({
      kind: "'royalty.state_snapshot'",
      payload: stateSnapshotPayload,
    }),
  ),
  "royalty.game_started": lazy(() =>
    eventEnvelope.and({
      kind: "'royalty.game_started'",
      payload: gameStartedPayload,
    }),
  ),
  "royalty.hand_played": lazy(() =>
    eventEnvelope.and({
      kind: "'royalty.hand_played'",
      payload: handPlayedPayload,
    }),
  ),
  "royalty.passed": lazy(() =>
    eventEnvelope.and({ kind: "'royalty.passed'", payload: passedPayload }),
  ),
  "royalty.game_ended": lazy(() =>
    eventEnvelope.and({
      kind: "'royalty.game_ended'",
      payload: gameEndedPayload,
    }),
  ),
  "royalty.started": lazy(() =>
    eventEnvelope.and({ kind: "'royalty.started'", payload: startedPayload }),
  ),
  "royalty.seat_changed": lazy(() =>
    eventEnvelope.and({ kind: "'royalty.seat_changed'", payload: seatChangedPayload }),
  ),
  "tictactoe.state_snapshot": lazy(() =>
    eventEnvelope.and({
      kind: "'tictactoe.state_snapshot'",
      payload: tictactoeStateSnapshotPayload,
    }),
  ),
  "tictactoe.game_started": lazy(() =>
    eventEnvelope.and({
      kind: "'tictactoe.game_started'",
      payload: tictactoeGameStartedPayload,
    }),
  ),
  "tictactoe.moved": lazy(() =>
    eventEnvelope.and({ kind: "'tictactoe.moved'", payload: movedPayload }),
  ),
};

export type IntentKind = keyof typeof intentSchemas;

export type EventKind = keyof typeof eventSchemas;

// Unions of every kind's parsed shape. Types only: no union schema is built,
// since every decode looks up its kind's own schema.
export type KnownIntent = ReturnType<(typeof intentSchemas)[IntentKind]>["infer"];

export type KnownEvent = ReturnType<(typeof eventSchemas)[EventKind]>["infer"];

export const durable: Record<EventKind, boolean> = {
  "chat.message_sent": true,
  "chat.typing": false,
  "room.snapshot": false,
  "room.intent_rejected": false,
  "room.member_joined": true,
  "room.member_left": true,
  "room.member_online": false,
  "room.member_offline": false,
  "royalty.state_snapshot": false,
  "royalty.game_started": true,
  "royalty.hand_played": true,
  "royalty.passed": true,
  "royalty.game_ended": true,
  "royalty.started": true,
  "royalty.seat_changed": true,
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
  "room.member_online": true,
  "room.member_offline": true,
  "royalty.state_snapshot": true,
  "royalty.game_started": true,
  "royalty.hand_played": true,
  "royalty.passed": true,
  "royalty.game_ended": true,
  "royalty.started": true,
  "royalty.seat_changed": true,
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
  "royalty.vacate": true,
  "tictactoe.move": false,
  "tictactoe.rematch": false,
};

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

  const intent = intentSchemas[envelope.kind]()(json);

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

  const event = eventSchemas[envelope.kind]()(envelope);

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
