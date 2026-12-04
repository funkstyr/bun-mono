import { describe, expect, it } from "vitest";

import {
  broadcastToSpectators,
  decodeEvent,
  decodeIntent,
  durable,
  nextRoomSlugOf,
  parseKnownEvent,
  systemOnlyIntent,
} from "./kinds";
import type { EventKind, IntentDecodeResult, KnownEvent, KnownIntent, ParseResult } from "./kinds";
import { SNAPSHOT_EVENT_LIMIT } from "./limits";

function validSendMessageIntent() {
  return {
    kind: "chat.send_message",
    payload: { text: "hello" },
    intentId: "i-1",
  } satisfies KnownIntent;
}

function validMessageSentEvent() {
  return {
    kind: "chat.message_sent",
    payload: { text: "hello" },
    id: "e-1",
    ts: 1_700_000_000_000,
    position: 0,
    from: "user-1",
    durable: true,
  } satisfies KnownEvent;
}

function validIntentRejectedEvent() {
  return {
    kind: "room.intent_rejected",
    payload: { intentId: "i-1", reason: "rate_limit_send_message" },
    id: "e-2",
    ts: 1_700_000_000_001,
    position: 1,
    from: null,
    durable: false,
    replyTo: "i-1",
  } satisfies KnownEvent;
}

function validRoomSnapshotEvent() {
  return {
    kind: "room.snapshot",
    payload: {
      members: [
        {
          userId: "user-1",
          slot: 0,
          displayName: "Alice",
          online: true,
          lastSeenAt: null,
        },
      ],
      recentEvents: [validMessageSentEvent()],
      spectatorCount: 0,
      yourRole: "member",
      yourSlot: 0,
      yourUserId: "user-1",
    },
    id: "e-3",
    ts: 1_700_000_000_002,
    position: 2,
    from: null,
    durable: false,
  } satisfies KnownEvent;
}

function errorOf<T>(result: ParseResult<T> | IntentDecodeResult): string {
  return result.ok ? "" : result.error;
}

function valueOf<T>(result: ParseResult<T>): T | null {
  return result.ok ? result.value : null;
}

function intentOf(result: IntentDecodeResult): KnownIntent | null {
  return result.ok ? result.value : null;
}

const nonObjectFrames = ["null", '"foo"', "42", "true", "[]"] as const;

describe("decodeIntent — happy path", () => {
  it("accepts a well-formed chat.send_message intent", () => {
    const result = decodeIntent(JSON.stringify(validSendMessageIntent()));
    expect(result.ok).toBe(true);
    expect(intentOf(result)?.kind).toBe("chat.send_message");
    expect(intentOf(result)?.intentId).toBe("i-1");
  });

  it("accepts a chat.typing_ping intent with an empty payload", () => {
    const result = decodeIntent(
      JSON.stringify({
        kind: "chat.typing_ping",
        payload: {},
        intentId: "i-typing",
      }),
    );

    expect(result.ok).toBe(true);
    expect(intentOf(result)?.kind).toBe("chat.typing_ping");
  });

  it("accepts a room.leave intent with an empty payload", () => {
    const result = decodeIntent(
      JSON.stringify({
        kind: "room.leave",
        payload: {},
        intentId: "i-leave",
      }),
    );

    expect(result.ok).toBe(true);
    expect(intentOf(result)?.kind).toBe("room.leave");
  });
});

describe("decodeIntent — sad paths", () => {
  it("rejects an unknown kind with unknown_intent_kind:<kind>", () => {
    const result = decodeIntent(
      JSON.stringify({
        kind: "chat.unknown_action",
        payload: {},
        intentId: "i-1",
      }),
    );

    expect(result).toEqual({
      ok: false,
      error: "unknown_intent_kind:chat.unknown_action",
      intentId: "i-1",
    });
  });

  it("rejects a malformed envelope (missing intentId) with a non-empty error", () => {
    const result = decodeIntent(
      JSON.stringify({ kind: "chat.send_message", payload: { text: "hi" } }),
    );

    expect(result.ok).toBe(false);
    expect(errorOf(result).length).toBeGreaterThan(0);
    expect(errorOf(result).startsWith("unknown_intent_kind:")).toBe(false);
  });

  it("rejects a malformed payload (empty text) with a non-empty error", () => {
    const result = decodeIntent(
      JSON.stringify({
        kind: "chat.send_message",
        payload: { text: "" },
        intentId: "i-1",
      }),
    );

    expect(result.ok).toBe(false);
    expect(errorOf(result).length).toBeGreaterThan(0);
    expect(errorOf(result).startsWith("unknown_intent_kind:")).toBe(false);
  });

  it("rejects a malformed payload (text too long)", () => {
    const result = decodeIntent(
      JSON.stringify({
        kind: "chat.send_message",
        payload: { text: "a".repeat(2001) },
        intentId: "i-1",
      }),
    );

    expect(result.ok).toBe(false);
  });

  it("echoes the intentId of a rejected intent when one is readable", () => {
    const result = decodeIntent(
      JSON.stringify({ kind: "chat.send_message", payload: {}, intentId: "i-9" }),
    );

    expect(result).toMatchObject({ ok: false, intentId: "i-9" });
  });

  for (const bad of nonObjectFrames) {
    it(`rejects non-object input (${bad})`, () => {
      const result = decodeIntent(bad);
      expect(result.ok).toBe(false);
      expect(errorOf(result).length).toBeGreaterThan(0);
    });
  }

  it("rejects a frame that is not JSON with invalid_json", () => {
    expect(decodeIntent("{not json")).toEqual({ ok: false, error: "invalid_json", intentId: "" });
  });
});

describe("decodeEvent — happy paths for each event kind", () => {
  it("accepts chat.message_sent", () => {
    const result = decodeEvent(JSON.stringify(validMessageSentEvent()));
    expect(result.ok).toBe(true);
    expect(valueOf(result)?.kind).toBe("chat.message_sent");
  });

  it("accepts chat.typing", () => {
    const result = decodeEvent(
      JSON.stringify({
        kind: "chat.typing",
        payload: { userId: "user-1" },
        id: "e-typing",
        ts: 1_700_000_000_010,
        position: 5,
        from: "user-1",
        durable: false,
      }),
    );

    expect(result.ok).toBe(true);
    expect(valueOf(result)?.kind).toBe("chat.typing");
  });

  it("accepts room.intent_rejected with a replyTo", () => {
    const result = decodeEvent(JSON.stringify(validIntentRejectedEvent()));
    expect(result.ok).toBe(true);
    expect(valueOf(result)?.kind).toBe("room.intent_rejected");
    expect(valueOf(result)?.replyTo).toBe("i-1");
  });

  it("accepts room.snapshot, including nested recentEvents", () => {
    const result = decodeEvent(JSON.stringify(validRoomSnapshotEvent()));
    expect(result.ok).toBe(true);
    expect(valueOf(result)?.kind).toBe("room.snapshot");
  });

  it("accepts room.snapshot with yourUserId: null (Spectator connection)", () => {
    const base = validRoomSnapshotEvent();

    const result = decodeEvent(
      JSON.stringify({
        ...base,
        payload: { ...base.payload, yourRole: "spectator", yourSlot: null, yourUserId: null },
      }),
    );

    expect(result.ok).toBe(true);
  });
});

describe("decodeEvent — sad paths", () => {
  it("rejects an unknown kind with unknown_event_kind:<kind>", () => {
    const result = decodeEvent(
      JSON.stringify({
        kind: "chat.something_else",
        payload: {},
        id: "e-1",
        ts: 0,
        position: 0,
        from: null,
        durable: false,
      }),
    );

    expect(result).toEqual({
      ok: false,
      error: "unknown_event_kind:chat.something_else",
    });
  });

  it("rejects a malformed envelope (missing durable)", () => {
    const { durable: _durable, ...without } = validMessageSentEvent();
    const result = decodeEvent(JSON.stringify(without));
    expect(result.ok).toBe(false);
    expect(errorOf(result).length).toBeGreaterThan(0);
    expect(errorOf(result).startsWith("unknown_event_kind:")).toBe(false);
  });

  it("rejects a malformed envelope (negative position)", () => {
    const result = decodeEvent(JSON.stringify({ ...validMessageSentEvent(), position: -1 }));
    expect(result.ok).toBe(false);
  });

  it("rejects a malformed chat.message_sent payload (empty text)", () => {
    const result = decodeEvent(
      JSON.stringify({
        ...validMessageSentEvent(),
        payload: { text: "" },
      }),
    );

    expect(result.ok).toBe(false);
  });

  it("rejects a malformed room.snapshot payload (recentEvents past the limit)", () => {
    const base = validRoomSnapshotEvent();

    const oversized = Array.from({ length: SNAPSHOT_EVENT_LIMIT + 1 }, () =>
      validMessageSentEvent(),
    );

    const result = decodeEvent(
      JSON.stringify({
        ...base,
        payload: { ...base.payload, recentEvents: oversized },
      }),
    );

    expect(result.ok).toBe(false);
  });

  it("rejects a malformed room.snapshot payload (bad yourRole)", () => {
    const base = validRoomSnapshotEvent();

    const result = decodeEvent(
      JSON.stringify({
        ...base,
        payload: { ...base.payload, yourRole: "guest" },
      }),
    );

    expect(result.ok).toBe(false);
  });

  it("rejects a malformed room.intent_rejected payload (missing reason)", () => {
    const base = validIntentRejectedEvent();

    const result = decodeEvent(
      JSON.stringify({
        ...base,
        payload: { intentId: "i-1" },
      }),
    );

    expect(result.ok).toBe(false);
  });

  for (const bad of nonObjectFrames) {
    it(`rejects non-object input (${bad})`, () => {
      const result = decodeEvent(bad);
      expect(result.ok).toBe(false);
      expect(errorOf(result).length).toBeGreaterThan(0);
    });
  }

  it("rejects a frame that is not JSON with invalid_json", () => {
    expect(decodeEvent("{not json")).toEqual({ ok: false, error: "invalid_json" });
  });
});

describe("durable registry", () => {
  const cases: Array<[EventKind, boolean]> = [
    ["chat.message_sent", true],
    ["chat.typing", false],
    ["room.snapshot", false],
    ["room.intent_rejected", false],
    ["room.member_joined", true],
    ["room.member_left", true],
    ["room.member_online", false],
    ["room.member_offline", false],
    ["room.member_renamed", false],
    ["room.closed", true],
    ["room.next", true],
    ["royalty.state_snapshot", false],
    ["royalty.game_started", true],
    ["royalty.hand_played", true],
    ["royalty.passed", true],
    ["royalty.game_ended", true],
    ["royalty.tribute_started", true],
    ["royalty.tribute_asked", true],
    ["royalty.tribute_hit", true],
    ["royalty.tribute_miss", true],
    ["royalty.tribute_returned", true],
    ["tictactoe.state_snapshot", false],
    ["tictactoe.game_started", true],
    ["tictactoe.moved", true],
  ];

  for (const [kind, expected] of cases) {
    it(`durable[${kind}] === ${expected}`, () => {
      expect(durable[kind]).toBe(expected);
    });
  }

  it("contains exactly the event kinds defined so far", () => {
    expect(Object.keys(durable).toSorted()).toEqual(
      [
        "chat.message_sent",
        "chat.typing",
        "room.intent_rejected",
        "room.snapshot",
        "room.member_joined",
        "room.member_left",
        "room.member_online",
        "room.member_offline",
        "room.member_renamed",
        "room.closed",
        "room.next",
        "royalty.state_snapshot",
        "royalty.game_started",
        "royalty.hand_played",
        "royalty.passed",
        "royalty.game_ended",
        "royalty.started",
        "royalty.seat_changed",
        "royalty.tribute_started",
        "royalty.tribute_asked",
        "royalty.tribute_hit",
        "royalty.tribute_miss",
        "royalty.tribute_returned",
        "tictactoe.state_snapshot",
        "tictactoe.game_started",
        "tictactoe.moved",
      ].toSorted(),
    );
  });
});

describe("broadcastToSpectators registry", () => {
  const cases: Array<[EventKind, boolean]> = [
    ["chat.message_sent", true],
    ["chat.typing", false],
    ["room.snapshot", true],
    ["room.intent_rejected", true],
    ["room.member_joined", true],
    ["room.member_left", true],
    ["room.member_online", true],
    ["room.member_offline", true],
    ["room.member_renamed", true],
    ["room.closed", true],
    ["room.next", true],
    ["royalty.state_snapshot", true],
    ["royalty.game_started", true],
    ["royalty.hand_played", true],
    ["royalty.passed", true],
    ["royalty.game_ended", true],
    ["royalty.started", true],
    ["royalty.seat_changed", true],
    ["royalty.tribute_started", true],
    ["royalty.tribute_asked", true],
    ["royalty.tribute_hit", true],
    ["royalty.tribute_miss", true],
    ["royalty.tribute_returned", true],
    ["tictactoe.state_snapshot", true],
    ["tictactoe.game_started", true],
    ["tictactoe.moved", true],
  ];

  for (const [kind, expected] of cases) {
    it(`broadcastToSpectators[${kind}] === ${expected}`, () => {
      expect(broadcastToSpectators[kind]).toBe(expected);
    });
  }

  it("has an entry for every event kind in the durable registry", () => {
    expect(Object.keys(broadcastToSpectators).toSorted()).toEqual(Object.keys(durable).toSorted());
  });
});

describe("systemOnlyIntent registry", () => {
  it("only the server's own bot_tick and vacate are system-only", () => {
    expect(systemOnlyIntent).toEqual({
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
    });
  });
});

describe("royalty kinds", () => {
  it("decodes a royalty.bot_tick intent", () => {
    const raw = JSON.stringify({
      kind: "royalty.bot_tick",
      payload: { action: "pass", seat: 1 },
      intentId: "i-9",
    });

    expect(decodeIntent(raw)).toEqual({ ok: true, value: JSON.parse(raw) });
  });

  it("decodes a royalty.hand_played event", () => {
    const event = {
      kind: "royalty.hand_played",
      payload: {
        seat: 0,
        hand: {
          type: "pair",
          cards: [
            { rank: "K", suit: "C" },
            { rank: "K", suit: "H" },
          ],
        },
      },
      id: "e-9",
      ts: 1,
      position: 4,
      from: null,
      durable: true,
    } satisfies KnownEvent;

    expect(decodeEvent(JSON.stringify(event))).toEqual({ ok: true, value: event });
  });
});

describe("tictactoe kinds", () => {
  it("decodes a tictactoe.move intent", () => {
    const raw = JSON.stringify({ kind: "tictactoe.move", payload: { cell: 4 }, intentId: "i-1" });

    expect(decodeIntent(raw)).toEqual({
      ok: true,
      value: { kind: "tictactoe.move", payload: { cell: 4 }, intentId: "i-1" },
    });
  });

  it("rejects a tictactoe.move off the board, echoing its intentId", () => {
    const raw = JSON.stringify({ kind: "tictactoe.move", payload: { cell: 12 }, intentId: "i-2" });
    const result = decodeIntent(raw);

    expect(result.ok).toBe(false);
    expect(result.ok ? null : result.intentId).toBe("i-2");
  });
});

describe("parseKnownEvent", () => {
  it("accepts an already-parsed event", () => {
    const event = validMessageSentEvent();

    expect(parseKnownEvent(event)).toEqual({ ok: true, value: event });
  });

  it("rejects an unregistered kind with unknown_event_kind:<kind>", () => {
    const result = parseKnownEvent({ ...validMessageSentEvent(), kind: "chat.nope" });

    expect(result).toEqual({ ok: false, error: "unknown_event_kind:chat.nope" });
  });

  it("rejects a payload that doesn't match its kind", () => {
    const result = parseKnownEvent({ ...validMessageSentEvent(), payload: { text: "" } });

    expect(result.ok).toBe(false);
  });
});

describe("Play again", () => {
  it("decodes royalty.play_again naming the next Room", () => {
    const raw = JSON.stringify({
      kind: "royalty.play_again",
      payload: { nextSlug: "aB3dE5gH7k" },
      intentId: "i-again",
    });

    expect(decodeIntent(raw)).toEqual({ ok: true, value: JSON.parse(raw) });
  });

  it("refuses a next Room that isn't a Room slug (a URL, a path)", () => {
    for (const nextSlug of ["https://evil.example", "../admin", "ab", ""]) {
      const raw = JSON.stringify({
        kind: "royalty.play_again",
        payload: { nextSlug },
        intentId: "i",
      });

      expect(decodeIntent(raw).ok).toBe(false);
    }
  });

  it("decodes room.next", () => {
    const raw = JSON.stringify({
      kind: "room.next",
      payload: { slug: "aB3dE5gH7k" },
      id: "e-next",
      ts: 1,
      position: 3,
      from: "u_alice",
      durable: true,
    });

    expect(decodeEvent(raw)).toEqual({ ok: true, value: JSON.parse(raw) });
  });

  it("reads the next Room's slug off Play again, and off nothing else", () => {
    expect(
      nextRoomSlugOf({
        kind: "royalty.play_again",
        payload: { nextSlug: "aB3dE5gH7k" },
        intentId: "i",
      }),
    ).toBe("aB3dE5gH7k");
    expect(nextRoomSlugOf({ kind: "royalty.close_room", payload: {}, intentId: "i" })).toBeNull();
  });
});
