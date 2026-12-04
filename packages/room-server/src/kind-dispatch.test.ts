import { type } from "arktype";
import { describe, expect, it } from "vitest";

import { messageSentPayload } from "@projects/room-protocol/chat";
import type { EventEnvelope } from "@projects/room-protocol/envelope";
import type { KnownEvent } from "@projects/room-protocol/kinds";
import type { ActorIntent, ReducerContext, RoomRow } from "@projects/room-protocol/room-kind";
import { royaltyRoomKind } from "@projects/royalty/room";

import { chatRoomKind } from "./chat-kind";
import { dispatchByKind } from "./kind-dispatch";
import type { DispatchedState } from "./kind-dispatch";

const chatState = type({ messages: type({ payload: messageSentPayload }).array() });

const room: RoomRow = {
  id: "room-r",
  slug: "slug-r",
  kind: "royalty",
  name: null,
  createdBy: "alice",
  createdAt: 0,
};

const ctx: ReducerContext = { now: () => 1000, nextEventId: () => "e-1", fromUserId: "alice" };

const royaltyWithChat = dispatchByKind(royaltyRoomKind, [chatRoomKind]);

const chatOnly = dispatchByKind(chatRoomKind);

const say: ActorIntent = { kind: "chat.send_message", payload: { text: "gg" }, intentId: "i-1" };

const start: ActorIntent = { kind: "royalty.start", payload: {}, intentId: "i-2" };

type RoyaltyRoomState = DispatchedState<ReturnType<typeof royaltyRoomKind.reducer.initialState>>;

function handled(
  state: RoyaltyRoomState,
  intent: ActorIntent,
): { state: RoyaltyRoomState; emit: Array<EventEnvelope> } {
  const result = royaltyWithChat.reducer.handle(state, intent, ctx);

  if (!result.ok) {
    throw new Error(`rejected: ${result.reason}`);
  }

  return result;
}

// Chat's state is opaque to the dispatcher; read it back as the protocol's
// message events.
function chatTexts(state: RoyaltyRoomState): Array<string> {
  const chat = chatState.assert(state.companions.get("chat"));

  return chat.messages.map((m) => m.payload.text);
}

function royaltyStarted(state: RoyaltyRoomState): boolean {
  return state.own.started;
}

describe("dispatchByKind — a Royalty Room that also takes chat", () => {
  it("keeps the Room's own kind and starts every reducer's state", () => {
    const state = royaltyWithChat.reducer.initialState(room);

    expect(royaltyWithChat.kind).toBe("royalty");
    expect(chatTexts(state)).toEqual([]);
    expect(royaltyStarted(state)).toBe(false);
  });

  it("routes a chat.* intent to the chat reducer and leaves the Game alone", () => {
    const initial = royaltyWithChat.reducer.initialState(room);

    const { state, emit } = handled(initial, say);

    expect(emit.map((e) => e.kind)).toEqual(["chat.message_sent"]);
    expect(chatTexts(state)).toEqual(["gg"]);
    expect(state.own).toBe(initial.own);
  });

  it("routes a royalty.* intent to the Royalty reducer and leaves chat alone", () => {
    const initial = royaltyWithChat.reducer.initialState(room);

    const { state, emit } = handled(initial, start);

    expect(emit.map((e) => e.kind)).toEqual(["royalty.started"]);
    expect(royaltyStarted(state)).toBe(true);
    expect(state.companions).toBe(initial.companions);
  });

  it("refuses an intent of a kind the Room doesn't take as unknown_intent_kind", () => {
    const initial = royaltyWithChat.reducer.initialState(room);
    const move: ActorIntent = { kind: "tictactoe.move", payload: { cell: 0 }, intentId: "i-3" };

    expect(royaltyWithChat.reducer.handle(initial, move, ctx)).toEqual({
      ok: false,
      reason: "unknown_intent_kind",
    });
  });

  it("rehydrates each reducer from its own events and the Room's", () => {
    const events: Array<KnownEvent> = [
      {
        kind: "royalty.started",
        payload: {},
        id: "e-1",
        ts: 1,
        position: 0,
        from: "alice",
        durable: true,
      },
      {
        kind: "chat.message_sent",
        payload: { text: "hi" },
        id: "e-2",
        ts: 2,
        position: 1,
        from: "alice",
        durable: true,
      },
    ];

    const state = royaltyWithChat.reducer.rehydrate(
      royaltyWithChat.reducer.initialState(room),
      events,
    );

    expect(chatTexts(state)).toEqual(["hi"]);
    expect(royaltyStarted(state)).toBe(true);
  });

  it("shows each viewer the Royalty Table", () => {
    const state = royaltyWithChat.reducer.initialState(room);

    expect(royaltyWithChat.reducer.view?.(state, "alice")?.kind).toBe("royalty.state_snapshot");
  });

  it("redacts a Royalty event with the Royalty reducer and passes chat through", () => {
    const dealt: EventEnvelope = {
      kind: "royalty.game_started",
      payload: { gameNumber: 1, opener: 0, seed: 42 },
      id: "e-1",
      ts: 1,
      position: 0,
      from: null,
      durable: true,
    };

    const message: EventEnvelope = { ...dealt, kind: "chat.message_sent", payload: { text: "x" } };

    expect(royaltyWithChat.reducer.redact?.(dealt).payload).toEqual({ gameNumber: 1, opener: 0 });
    expect(royaltyWithChat.reducer.redact?.(message)).toBe(message);
  });

  it("drives the bots from the Royalty state once the Room has started", () => {
    const { state } = handled(royaltyWithChat.reducer.initialState(room), start);

    const tick = royaltyWithChat.driver?.next(state, {
      random: () => 0.5,
      nextIntentId: () => "t",
    });

    expect(tick?.intent.kind).toBe("royalty.bot_tick");
  });

  it("reads Seats, fill and vacate from the Royalty module", () => {
    const state = royaltyWithChat.reducer.initialState(room);

    expect(royaltyWithChat.hasOpenSeat?.(state)).toBe(true);
    expect(royaltyWithChat.table?.fill(state)).toEqual({ humanSeats: 0, queued: 0 });
    expect(royaltyWithChat.memberCap).toBe(royaltyRoomKind.memberCap);
    expect(royaltyWithChat.vacate?.("alice", "v-1").kind).toBe("royalty.vacate");
  });

  it("names who holds a Seat from the Royalty state", () => {
    const claim: ActorIntent = { kind: "royalty.claim_seat", payload: {}, intentId: "i-3" };
    const { state } = handled(royaltyWithChat.reducer.initialState(room), claim);

    expect(royaltyWithChat.seatHolders?.(state)).toEqual([
      { userId: "alice", seat: 0, name: "North" },
    ]);
  });

  it("applies chat's send budget and typing debounce beside Royalty's own budgets", () => {
    const budgets = royaltyWithChat.intentPolicy?.rateLimits?.map((l) => l.reason);

    expect(budgets).toEqual([
      "rate_limit_game_action",
      "rate_limit_tribute",
      "rate_limit_send_message",
    ]);
    expect(royaltyWithChat.intentPolicy?.debounced).toEqual(chatRoomKind.intentPolicy?.debounced);
  });

  it("refuses to combine two kinds that both rate-limit an intent", () => {
    expect(() => dispatchByKind(chatRoomKind, [{ ...chatRoomKind, kind: "royalty" }])).toThrow(
      /chat.send_message/,
    );
  });

  it("refuses to combine two budgets that share a reason", () => {
    const budget = {
      intentKinds: ["royalty.pass"],
      count: 1,
      windowMs: 1,
      reason: "rate_limit_send_message",
    } as const;

    expect(() =>
      dispatchByKind({ ...royaltyRoomKind, intentPolicy: { rateLimits: [budget] } }, [
        chatRoomKind,
      ]),
    ).toThrow(/rate_limit_send_message/);
  });

  it("refuses to combine two kinds that both debounce an event", () => {
    const typing = { debounced: { eventKind: "chat.typing", ms: 1 } };

    expect(() =>
      dispatchByKind({ ...royaltyRoomKind, intentPolicy: typing }, [chatRoomKind]),
    ).toThrow(/debounced/);
  });
});

describe("dispatchByKind — a Chat Room on its own", () => {
  it("refuses a royalty.* intent as unknown_intent_kind", () => {
    const state = chatOnly.reducer.initialState({ ...room, kind: "chat" });

    expect(chatOnly.reducer.handle(state, start, ctx)).toEqual({
      ok: false,
      reason: "unknown_intent_kind",
    });
  });

  it("has no view, driver or Seats", () => {
    const state = chatOnly.reducer.initialState({ ...room, kind: "chat" });

    expect(chatOnly.reducer.view?.(state, "alice") ?? null).toBeNull();
    expect(chatOnly.driver).toBeUndefined();
    expect(chatOnly.table).toBeUndefined();
    expect(chatOnly.hasOpenSeat).toBeUndefined();
    expect(chatOnly.seatHolders).toBeUndefined();
  });
});
