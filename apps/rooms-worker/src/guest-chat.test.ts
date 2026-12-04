import { describe, expect, it } from "vitest";

import type { EventEnvelope } from "@projects/room-protocol/envelope";
import { createDebounceState } from "@projects/room-server/debounce";

import {
  chatRejection,
  debounced,
  receivesEvent,
  seatNamesToAnnounce,
  SEAT_REQUIRED,
} from "./guest-chat";

function event(kind: string, from: string | null = "g-1"): EventEnvelope {
  return { kind, payload: {}, id: kind, ts: 0, position: 0, from, durable: false };
}

describe("chatRejection", () => {
  it("lets a guest holding a Seat send chat and typing", () => {
    expect(chatRejection("chat.send_message", true)).toBeNull();
    expect(chatRejection("chat.typing_ping", true)).toBeNull();
  });

  it("refuses chat and typing from a guest without a Seat as seat_required", () => {
    expect(chatRejection("chat.send_message", false)).toBe(SEAT_REQUIRED);
    expect(chatRejection("chat.typing_ping", false)).toBe(SEAT_REQUIRED);
  });

  it("leaves the game's own intents to its reducer, Seat or not", () => {
    expect(chatRejection("royalty.claim_seat", false)).toBeNull();
  });

  it("checks nothing in a kind without Seats, whose reducer refuses chat itself", () => {
    expect(chatRejection("chat.send_message", null)).toBeNull();
  });
});

describe("receivesEvent", () => {
  it("shows chat messages to every connection, Spectators included", () => {
    expect(receivesEvent("chat.message_sent", true)).toBe(true);
    expect(receivesEvent("chat.message_sent", false)).toBe(true);
  });

  it("shows typing only to connections that can chat", () => {
    expect(receivesEvent("chat.typing", true)).toBe(true);
    expect(receivesEvent("chat.typing", false)).toBe(false);
  });

  it("passes an event kind the protocol doesn't know to everyone", () => {
    expect(receivesEvent("other.thing", false)).toBe(true);
  });
});

describe("debounced", () => {
  const policy = { eventKind: "chat.typing", ms: 1500 };

  it("drops a sender's typing inside the window and keeps everything else", () => {
    const state = createDebounceState();
    const say = event("chat.message_sent");

    expect(debounced([event("chat.typing"), say], policy, state, "g-1", 0)).toHaveLength(2);
    expect(debounced([event("chat.typing"), say], policy, state, "g-1", 100)).toEqual([say]);
    expect(debounced([event("chat.typing")], policy, state, "g-1", 1500)).toHaveLength(1);
  });

  it("drops nothing in a kind without a debounced event", () => {
    const events = [event("chat.typing"), event("chat.typing")];

    expect(debounced(events, undefined, createDebounceState(), "g-1", 0)).toEqual(events);
  });
});

describe("seatNamesToAnnounce", () => {
  const north = { userId: "g-1", seat: 0, name: "North" };
  const east = { userId: "g-2", seat: 1, name: "East" };

  it("announces a guest who just took a Seat, by its name", () => {
    expect(seatNamesToAnnounce([north], [north, east])).toEqual([east]);
  });

  it("announces a guest whose Seat changed, and nobody already known", () => {
    const moved = { ...north, seat: 2, name: "South" };

    expect(seatNamesToAnnounce([north, east], [moved, east])).toEqual([moved]);
  });

  it("announces nobody when a guest gives their Seat up", () => {
    expect(seatNamesToAnnounce([north, east], [north])).toEqual([]);
  });
});
