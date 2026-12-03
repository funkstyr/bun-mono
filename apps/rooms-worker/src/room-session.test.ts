import { describe, expect, it } from "vitest";

import { tictactoeReducer } from "@projects/room-server/tictactoe-reducer";
import type { RoomRow } from "@projects/room-server/types";

import {
  guestPlayerId,
  isGuestSecret,
  listingStatus,
  lobbyCall,
  slugFor,
  stepRoom,
  viewEnvelope,
} from "./room-session";
import type { ListingFacts, RoomReducerAny } from "./room-session";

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

  it("passes the reducer's game signals through", () => {
    const step = stepRoom(reducer, reducer.initialState(room), move, "alice", 0, clock);

    expect(step).toMatchObject({ ok: true, signals: [{ kind: "game_started" }] });
  });

  it("a Room with no stored slug is keyed by its object id", () => {
    expect(slugFor({ slug: null }, "do-id-1")).toBe("do-id-1");
    expect(slugFor({ slug: "abc" }, "do-id-1")).toBe("abc");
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

// A public tic-tac-toe Room whose creator `g-1` is the only guest here.
const waiting: ListingFacts = {
  visibility: "public",
  creatorId: "g-1",
  hasOpenSeat: true,
  connectedGuestIds: ["g-1"],
  fill: null,
};

// A public Royalty table with two Players, two bots, nobody queued.
const royaltyTable: ListingFacts = {
  ...waiting,
  hasOpenSeat: true,
  connectedGuestIds: ["g-1", "g-2"],
  fill: { humanSeats: 2, queued: 0 },
};

describe("listingStatus", () => {
  it("lists a tic-tac-toe Room only while its creator waits alone", () => {
    expect(listingStatus(waiting)).toBe("listed");
    expect(listingStatus({ ...waiting, connectedGuestIds: ["g-1", "g-2"] })).toBe("delisted");
  });

  it("keeps a Royalty table listed after a second guest sits down", () => {
    expect(listingStatus(royaltyTable)).toBe("listed");
  });

  it("keeps a full Royalty table listed while its queue has room", () => {
    const full = { ...royaltyTable, hasOpenSeat: false, fill: { humanSeats: 4, queued: 7 } };

    expect(listingStatus(full)).toBe("listed");
    expect(listingStatus({ ...full, fill: { humanSeats: 4, queued: 8 } })).toBe("delisted");
  });

  it("never lists a private Royalty Room, or one nobody is connected to", () => {
    expect(listingStatus({ ...royaltyTable, visibility: "private" })).toBe("delisted");
    expect(listingStatus({ ...royaltyTable, connectedGuestIds: [] })).toBe("delisted");
  });
});

describe("lobbyCall", () => {
  const listed = { status: "listed", fill: { humanSeats: 2, queued: 0 } } as const;

  it("tells the Lobby when a Room is listed or delisted", () => {
    expect(lobbyCall({ status: "delisted", fill: null }, listed)).toBe("list");
    expect(lobbyCall(listed, { status: "delisted", fill: null })).toBe("delist");
  });

  it("re-tells the Lobby when a listed table's seat fill changes", () => {
    expect(lobbyCall(listed, { status: "listed", fill: { humanSeats: 3, queued: 0 } })).toBe(
      "list",
    );
  });

  it("stays quiet when nothing the Lobby shows has changed", () => {
    expect(lobbyCall(listed, { status: "listed", fill: { humanSeats: 2, queued: 0 } })).toBeNull();
    expect(
      lobbyCall({ status: "delisted", fill: null }, { status: "delisted", fill: null }),
    ).toBeNull();
  });
});
