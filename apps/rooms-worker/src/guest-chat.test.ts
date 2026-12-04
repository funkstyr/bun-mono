import { describe, expect, it } from "vitest";

import type { EventEnvelope } from "@projects/room-protocol/envelope";
import { createDebounceState } from "@projects/room-server/debounce";

import {
  authorNamesToRemember,
  chatRejection,
  debounced,
  historyNamesToAnnounce,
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

describe("authorNamesToRemember", () => {
  const north = { userId: "g-1", seat: 0, name: "North" };
  const east = { userId: "g-2", seat: 1, name: "East" };

  it("remembers the Seat name of a message's author the Room hasn't stored", () => {
    const said = [event("chat.message_sent", "g-2")];

    expect(authorNamesToRemember(said, [north, east], new Map())).toEqual([east]);
  });

  it("remembers nothing for an author already stored under the same Seat", () => {
    const said = [event("chat.message_sent", "g-1")];

    expect(authorNamesToRemember(said, [north], new Map([["g-1", north]]))).toEqual([]);
  });

  it("remembers an author's new Seat once they write from it", () => {
    const moved = { ...north, seat: 2, name: "South" };
    const said = [event("chat.message_sent", "g-1")];

    expect(authorNamesToRemember(said, [moved], new Map([["g-1", north]]))).toEqual([moved]);
  });

  it("skips typing, the Game's events and authors without a Seat", () => {
    const events = [
      event("chat.typing", "g-1"),
      event("royalty.passed", "g-1"),
      event("chat.message_sent", "g-9"),
    ];

    expect(authorNamesToRemember(events, [north], new Map())).toEqual([]);
  });
});

describe("historyNamesToAnnounce", () => {
  const north = { userId: "g-1", seat: 0, name: "North" };
  const east = { userId: "g-2", seat: 1, name: "East" };

  const remembered = new Map([
    ["g-1", north],
    ["g-2", east],
  ]);

  it("names each author of the history who holds no Seat now, once", () => {
    expect(historyNamesToAnnounce(["g-2", "g-1", "g-2"], remembered, [north])).toEqual([east]);
  });

  it("leaves out authors the Room never stored a name for", () => {
    expect(historyNamesToAnnounce(["g-9", null], remembered, [])).toEqual([]);
  });
});
