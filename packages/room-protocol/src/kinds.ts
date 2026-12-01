import { type } from "arktype";

import { sendMessagePayload, messageSentPayload, typingPingPayload, typingPayload } from "./chat";
import { eventEnvelope, intentEnvelope } from "./envelope";
import {
  memberJoinedPayload,
  memberLeftPayload,
  memberOfflinePayload,
  memberOnlinePayload,
} from "./member-events";
import { leaveRoomPayload } from "./room-intents";
import { intentRejectedPayload, roomSnapshotPayload } from "./system";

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
  "room.member_online": eventEnvelope.and({
    kind: "'room.member_online'",
    payload: memberOnlinePayload,
  }),
  "room.member_offline": eventEnvelope.and({
    kind: "'room.member_offline'",
    payload: memberOfflinePayload,
  }),
};

export type IntentKind = keyof typeof intentSchemas;

export type EventKind = keyof typeof eventSchemas;

export const knownIntent = intentSchemas["chat.send_message"]
  .or(intentSchemas["chat.typing_ping"])
  .or(intentSchemas["room.leave"]);

export type KnownIntent = typeof knownIntent.infer;

export const knownEvent = eventSchemas["chat.message_sent"]
  .or(eventSchemas["chat.typing"])
  .or(eventSchemas["room.snapshot"])
  .or(eventSchemas["room.intent_rejected"])
  .or(eventSchemas["room.member_joined"])
  .or(eventSchemas["room.member_left"])
  .or(eventSchemas["room.member_online"])
  .or(eventSchemas["room.member_offline"]);

export type KnownEvent = typeof knownEvent.infer;

export const durable: Record<EventKind, boolean> = {
  "chat.message_sent": true,
  "chat.typing": false,
  "room.snapshot": false,
  "room.intent_rejected": false,
  "room.member_joined": true,
  "room.member_left": true,
  "room.member_online": false,
  "room.member_offline": false,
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

  const intent = intentSchemas[envelope.kind](json);

  if (intent instanceof type.errors) {
    return { ok: false, error: intent.summary, intentId };
  }

  return { ok: true, value: intent };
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

  if (!isEventKind(envelope.kind)) {
    return { ok: false, error: `unknown_event_kind:${envelope.kind}` };
  }

  const event = eventSchemas[envelope.kind](json);

  if (event instanceof type.errors) {
    return { ok: false, error: event.summary };
  }

  return { ok: true, value: event };
}
