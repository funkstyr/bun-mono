import { describe, expect, it } from "vitest";

import type { EventEnvelope } from "@projects/room-protocol/envelope";

import { RecentEvents } from "./recent-events";

function event(kind: string, position: number): EventEnvelope {
  return { kind, payload: {}, id: `e${position}`, ts: 0, position, from: null, durable: true };
}

const positions = (events: ReadonlyArray<EventEnvelope>) => events.map((ev) => ev.position);

describe("RecentEvents", () => {
  it("keeps each kind's newest events, so one kind's traffic can't push out another's", () => {
    const recent = new RecentEvents(2);

    recent.record(event("chat.message_sent", 1));
    recent.record(event("chat.message_sent", 2));
    recent.record(event("chat.message_sent", 3));

    for (let position = 4; position <= 10; position++) {
      recent.record(event("royalty.played", position));
    }

    expect(positions(recent.list())).toEqual([2, 3, 9, 10]);
  });

  it("lists every kind's window in log order", () => {
    const recent = new RecentEvents(5);

    recent.record(event("chat.message_sent", 1));
    recent.record(event("room.member_joined", 2));
    recent.record(event("chat.message_sent", 3));

    expect(positions(recent.list())).toEqual([1, 2, 3]);
  });

  it("starts over from a replayed log, windowed the same way", () => {
    const recent = new RecentEvents(1);

    recent.record(event("chat.message_sent", 1));
    recent.reset([
      event("chat.message_sent", 5),
      event("chat.message_sent", 6),
      event("royalty.played", 7),
    ]);

    expect(positions(recent.list())).toEqual([6, 7]);
  });
});
