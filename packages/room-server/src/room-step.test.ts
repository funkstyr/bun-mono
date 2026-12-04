import { describe, expect, it } from "vitest";

import type { EventEnvelope } from "@projects/room-protocol/envelope";
import type { KnownEvent } from "@projects/room-protocol/kinds";
import type { ActorIntent, KindReducer, RoomRow } from "@projects/room-protocol/room-kind";

import { closesRoom, rejectionEnvelope, replayLog, stepRoom, viewEnvelope } from "./room-step";

// A tiny kind: each chat message is counted (durable) and announced with a
// typing blip (transient); "boom" is refused. Its view is the count.
type Count = { messages: number; mine: Record<string, number> };

const counter: KindReducer<Count> = {
  kind: "chat",
  initialState: () => ({ messages: 0, mine: {} }),
  rehydrate: (state, events) => ({ ...state, messages: state.messages + events.length }),
  handle(state, intent, ctx) {
    if (intent.kind !== "chat.send_message") {
      return { ok: false, reason: "unsupported" };
    }

    if (intent.payload.text === "boom") {
      return { ok: false, reason: "boom_refused" };
    }

    const base = { id: ctx.nextEventId(), ts: ctx.now(), position: 0, from: ctx.fromUserId };

    const emit: Array<EventEnvelope> = [
      { ...base, kind: "chat.typing", payload: { userId: ctx.fromUserId }, durable: false },
      { ...base, kind: "chat.message_sent", payload: { text: intent.payload.text }, durable: true },
      { ...base, kind: "chat.message_sent", payload: { text: "again" }, durable: true },
    ];

    const mine = { ...state.mine, [ctx.fromUserId]: (state.mine[ctx.fromUserId] ?? 0) + 1 };

    return {
      ok: true,
      state: { messages: state.messages + 1, mine },
      emit,
      signals: [{ kind: "game_started" }],
    };
  },
  view: (state, viewerUserId) =>
    viewerUserId === null ? null : { kind: "chat.count", payload: state.mine[viewerUserId] ?? 0 },
};

const room: RoomRow = {
  id: "room-1",
  slug: "slug-1",
  kind: "chat",
  name: null,
  createdBy: "alice",
  createdAt: 0,
};

const clock = { now: () => 50, nextEventId: () => "e-1" };

function send(text: string): ActorIntent {
  return { kind: "chat.send_message", payload: { text }, intentId: "i-1" };
}

describe("stepRoom", () => {
  it("positions each durable event from the Room's next position", () => {
    const step = stepRoom(counter, counter.initialState(room), send("hi"), "alice", 7, clock);

    expect(step).toMatchObject({
      ok: true,
      nextPosition: 9,
      events: [
        { kind: "chat.typing", position: 7, durable: false },
        { kind: "chat.message_sent", position: 7, from: "alice" },
        { kind: "chat.message_sent", position: 8 },
      ],
    });
  });

  it("returns the next state without touching the old one", () => {
    const before = counter.initialState(room);
    const step = stepRoom(counter, before, send("hi"), "alice", 0, clock);

    expect(step).toMatchObject({ ok: true, state: { messages: 1 } });
    expect(before.messages).toBe(0);
  });

  it("passes the reducer's game signals through", () => {
    const step = stepRoom(counter, counter.initialState(room), send("hi"), "alice", 0, clock);

    expect(step).toMatchObject({ ok: true, signals: [{ kind: "game_started" }] });
  });

  it("reports a reducer refusal with its reason", () => {
    const step = stepRoom(counter, counter.initialState(room), send("boom"), "alice", 3, clock);

    expect(step).toEqual({ ok: false, reason: "boom_refused" });
  });
});

describe("rejectionEnvelope", () => {
  it("is a transient room.intent_rejected for the sender at the current position", () => {
    expect(rejectionEnvelope("i-9", "not_your_turn", 4, clock)).toEqual({
      kind: "room.intent_rejected",
      payload: { intentId: "i-9", reason: "not_your_turn" },
      id: "e-1",
      ts: 50,
      position: 4,
      from: null,
      durable: false,
    });
  });
});

describe("viewEnvelope", () => {
  it("wraps the viewer's view in a transient event", () => {
    const state = { messages: 2, mine: { bob: 2 } };

    expect(viewEnvelope(counter, state, "bob", 5, clock)).toEqual({
      kind: "chat.count",
      payload: 2,
      id: "e-1",
      ts: 50,
      position: 5,
      from: null,
      durable: false,
    });
  });

  it("is null when the kind has no view for this viewer", () => {
    expect(viewEnvelope(counter, counter.initialState(room), null, 0, clock)).toBeNull();
  });
});

function sent(position: number): KnownEvent {
  return {
    kind: "chat.message_sent",
    payload: { text: "hi" },
    id: `e-${position}`,
    ts: 0,
    position,
    from: "alice",
    durable: true,
  };
}

describe("replayLog", () => {
  it("rebuilds the state from the logged events, oldest first", () => {
    const log = [0, 1, 2].map((position) => ({ position, event: sent(position) }));
    const replayed = replayLog(counter, counter.initialState(room), log);

    expect(replayed.state.messages).toBe(3);
    expect(replayed.durableEvents.map((e) => e.position)).toEqual([0, 1, 2]);
  });

  it("skips unreadable rows but still counts their position", () => {
    const log = [
      { position: 0, event: sent(0) },
      { position: 1, event: null },
    ];

    const replayed = replayLog(counter, counter.initialState(room), log);

    expect(replayed.durableEvents).toHaveLength(1);
    expect(replayed.nextPosition).toBe(2);
  });

  it("starts an empty log at position 0", () => {
    expect(replayLog(counter, counter.initialState(room), []).nextPosition).toBe(0);
  });
});

describe("closesRoom", () => {
  const closed: KnownEvent = { ...sent(4), kind: "room.closed", payload: {} };

  it("is true once the events include room.closed", () => {
    expect(closesRoom([sent(0), closed])).toBe(true);
  });

  it("is false for any other events", () => {
    expect(closesRoom([sent(0), sent(1)])).toBe(false);
  });

  it("marks a replayed log that holds room.closed as closed", () => {
    const log = [
      { position: 0, event: sent(0) },
      { position: 1, event: closed },
    ];

    expect(replayLog(counter, counter.initialState(room), log).closed).toBe(true);
    expect(replayLog(counter, counter.initialState(room), log.slice(0, 1)).closed).toBe(false);
  });
});
