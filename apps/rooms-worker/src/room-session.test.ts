import { describe, expect, it } from "vitest";

import { createSendRateLimitState } from "@projects/room-server/send-rate-limit";

import {
  closesNow,
  guestIntentRejection,
  guestPlayerId,
  isGuestSecret,
  listingStatus,
  lobbyCall,
  slugFor,
} from "./room-session";
import type { ListingFacts } from "./room-session";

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

  it("a Room with no stored slug is keyed by its object id", () => {
    expect(slugFor({ slug: null }, "do-id-1")).toBe("do-id-1");
    expect(slugFor({ slug: "abc" }, "do-id-1")).toBe("abc");
  });
});

// A public tic-tac-toe Room whose creator `g-1` is the only guest here.
const waiting: ListingFacts = {
  visibility: "public",
  creatorId: "g-1",
  hasOpenSeat: true,
  connectedGuestIds: ["g-1"],
  table: null,
  closed: false,
};

// A public Royalty table with two Players, two bots, nobody queued.
const royaltyTable: ListingFacts = {
  ...waiting,
  hasOpenSeat: true,
  connectedGuestIds: ["g-1", "g-2"],
  table: { fill: { humanSeats: 2, queued: 0 }, queueCap: 8 },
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
    const full = {
      ...royaltyTable,
      hasOpenSeat: false,
      table: { fill: { humanSeats: 4, queued: 7 }, queueCap: 8 },
    };

    expect(listingStatus(full)).toBe("listed");
    expect(
      listingStatus({ ...full, table: { fill: { humanSeats: 4, queued: 8 }, queueCap: 8 } }),
    ).toBe("delisted");
  });

  it("never lists a private Royalty Room, or one nobody is connected to", () => {
    expect(listingStatus({ ...royaltyTable, visibility: "private" })).toBe("delisted");
    expect(listingStatus({ ...royaltyTable, connectedGuestIds: [] })).toBe("delisted");
  });

  it("never lists a Room its host has closed", () => {
    expect(listingStatus({ ...royaltyTable, closed: true })).toBe("delisted");
    expect(listingStatus({ ...waiting, closed: true })).toBe("delisted");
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

describe("guestIntentRejection", () => {
  const budget = {
    intentKinds: ["royalty.pass"],
    count: 1,
    windowMs: 10_000,
    reason: "rate_limit_game_action",
  } as const;

  it("refuses every intent in a closed Room", () => {
    const limits = createSendRateLimitState();

    expect(
      guestIntentRejection(
        { closed: true, rateLimits: [], holdsSeat: true },
        limits,
        "royalty.claim_seat",
        "g-1",
        0,
      ),
    ).toBe("room_closed");
  });

  it("refuses an intent past the kind's send budget", () => {
    const room = { closed: false, rateLimits: [budget], holdsSeat: true };
    const limits = createSendRateLimitState();

    expect(guestIntentRejection(room, limits, "royalty.pass", "g-1", 0)).toBeNull();
    expect(guestIntentRejection(room, limits, "royalty.pass", "g-1", 1)).toBe(
      "rate_limit_game_action",
    );
  });

  it("refuses chat from a guest without a Seat before it spends their budget", () => {
    const chatBudget = {
      ...budget,
      intentKinds: ["chat.send_message"],
      reason: "rate_limit_send_message",
    } as const;

    const limits = createSendRateLimitState();
    const unseated = { closed: false, rateLimits: [chatBudget], holdsSeat: false };

    expect(guestIntentRejection(unseated, limits, "chat.send_message", "g-1", 0)).toBe(
      "seat_required",
    );
    expect(
      guestIntentRejection({ ...unseated, holdsSeat: true }, limits, "chat.send_message", "g-1", 1),
    ).toBeNull();
  });

  it("refuses chat in a closed Room as room_closed, Seat or not", () => {
    const room = { closed: true, rateLimits: [], holdsSeat: true };

    expect(
      guestIntentRejection(room, createSendRateLimitState(), "chat.send_message", "g-1", 0),
    ).toBe("room_closed");
  });
});

describe("closesNow", () => {
  const event = { id: "e", ts: 0, position: 0, from: null, durable: true, payload: {} };

  it("is true for the step that emits room.closed in an open Room", () => {
    expect(closesNow(false, [{ ...event, kind: "room.closed" }])).toBe(true);
  });

  it("is false for any other step, and once the Room is already closed", () => {
    expect(closesNow(false, [{ ...event, kind: "royalty.started" }])).toBe(false);
    expect(closesNow(true, [{ ...event, kind: "room.closed" }])).toBe(false);
  });
});
