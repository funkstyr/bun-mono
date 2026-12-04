import { describe, expect, it } from "vitest";

import { EVENT_LOG_CAP } from "@projects/room-server/room-step";

import { eventsToPrune } from "./event-log";
import type { StoredEventKind } from "./event-log";

function stored(kind: string | null, start: number, count: number): Array<StoredEventKind> {
  return Array.from({ length: count }, (_, i) => ({ position: start + i, kind }));
}

// A reader that fails the test if the store's kinds are read at all.
function unread(): Array<StoredEventKind> {
  throw new Error("read the log's kinds under the cap");
}

describe("eventsToPrune", () => {
  it("doesn't read the log's kinds while the whole log is within the cap", () => {
    expect(eventsToPrune(EVENT_LOG_CAP, unread, "royalty")).toEqual([]);
  });

  it("drops a kind's oldest events past its cap, leaving the Room's own kind alone", () => {
    const log = [
      ...stored("royalty.passed", 0, 3),
      ...stored("chat.message_sent", 3, EVENT_LOG_CAP + 2),
    ];

    expect(eventsToPrune(log.length, () => log, "royalty")).toEqual([3, 4]);
  });

  it("caps events whose kind can't be read together, apart from every kind", () => {
    const log = [
      ...stored("royalty.passed", 0, EVENT_LOG_CAP),
      ...stored(null, EVENT_LOG_CAP, EVENT_LOG_CAP + 1),
    ];

    expect(eventsToPrune(log.length, () => log, "royalty")).toEqual([EVENT_LOG_CAP]);
  });

  it("keeps room.closed", () => {
    const log = [
      { position: 0, kind: "room.closed" },
      ...stored("room.member_left", 1, EVENT_LOG_CAP + 1),
    ];

    expect(eventsToPrune(log.length, () => log, "royalty")).toEqual([1]);
  });
});
