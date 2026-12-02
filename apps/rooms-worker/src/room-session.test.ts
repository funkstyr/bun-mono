import { describe, expect, it } from "vitest";

import { tictactoeReducer } from "@projects/room-server/tictactoe-reducer";
import type { RoomRow } from "@projects/room-server/types";

import { guestPlayerId, isGuestSecret, stepRoom, viewEnvelope } from "./room-session";
import type { RoomReducerAny } from "./room-session";

const reducer: RoomReducerAny = tictactoeReducer;

const room: RoomRow = {
  id: "slug-1",
  slug: "slug-1",
  kind: "tictactoe",
  name: null,
  createdBy: "alice",
  createdAt: 0,
};

const clock = { now: () => 50, nextEventId: () => "e-1" };

describe("guest identity", () => {
  it("accepts a UUID-shaped secret and rejects junk", () => {
    expect(isGuestSecret(crypto.randomUUID())).toBe(true);
    expect(isGuestSecret("short")).toBe(false);
    expect(isGuestSecret("has spaces in it, nope")).toBe(false);
  });

  it("derives the same public id from the same secret", async () => {
    const secret = crypto.randomUUID();

    expect(await guestPlayerId(secret)).toBe(await guestPlayerId(secret));
  });

  it("never publishes the secret itself", async () => {
    const secret = crypto.randomUUID();
    const id = await guestPlayerId(secret);

    expect(id).not.toContain(secret);
    expect(id).toMatch(/^g-[0-9a-f]{16}$/);
  });
});

describe("stepRoom", () => {
  const move = { kind: "tictactoe.move", payload: { cell: 4 }, intentId: "i-1" } as const;

  it("positions each durable event from the Room's next position", () => {
    const step = stepRoom(reducer, reducer.initialState(room), move, "alice", 7, clock);

    expect(step).toMatchObject({
      ok: true,
      nextPosition: 8,
      events: [{ kind: "tictactoe.moved", position: 7, from: "alice" }],
    });
  });

  it("turns a reducer refusal into a rejection for the sender", () => {
    const step = stepRoom(reducer, reducer.initialState(room), move, "bob", 0, clock);

    expect(step).toMatchObject({
      ok: false,
      rejection: {
        kind: "room.intent_rejected",
        payload: { intentId: "i-1", reason: "not_your_turn" },
      },
    });
  });
});

describe("viewEnvelope", () => {
  it("wraps the kind's per-viewer view as a transient event", () => {
    const view = viewEnvelope(reducer, reducer.initialState(room), "alice", 3, clock);

    expect(view).toMatchObject({
      kind: "tictactoe.state_snapshot",
      position: 3,
      durable: false,
      payload: { mySide: "X" },
    });
  });
});
