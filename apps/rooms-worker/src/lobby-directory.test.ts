import { describe, expect, it } from "vitest";

import {
  delist,
  list,
  LISTING_TTL_MS,
  MAX_LISTINGS,
  OPEN_PAGE_SIZE,
  openListings,
  prune,
  quickMatch,
} from "./lobby-directory";
import type { Listing } from "./lobby-directory";

// A Lobby at its cap, every Listing confirmed at 1000.
const full: ReadonlyArray<Listing> = Array.from({ length: MAX_LISTINGS }, (_, i) => ({
  slug: `room${i}`,
  kind: "tictactoe",
  listedAt: 1000,
  confirmedAt: 1000,
  fill: null,
}));

describe("Lobby directory", () => {
  it("shows a listed Room as open for its kind", () => {
    const listings = list([], { slug: "abc123", kind: "tictactoe", fill: null }, 1000);

    expect(openListings(listings, "tictactoe", 1000)).toEqual([
      { slug: "abc123", kind: "tictactoe", waitingSince: 1000 },
    ]);
  });

  it("keeps a Room's original waiting time when it is listed again", () => {
    const first = list([], { slug: "abc123", kind: "tictactoe", fill: null }, 1000);

    const refreshed = list(first, { slug: "abc123", kind: "tictactoe", fill: null }, 5000);

    expect(openListings(refreshed, "tictactoe", 5000)).toEqual([
      { slug: "abc123", kind: "tictactoe", waitingSince: 1000 },
    ]);
  });

  it("drops a delisted Room", () => {
    const listed = list([], { slug: "abc123", kind: "tictactoe", fill: null }, 1000);

    expect(openListings(delist(listed, "abc123"), "tictactoe", 1000)).toEqual([]);
  });

  it("lists the longest-waiting Room first, even after it is refreshed", () => {
    const older = list([], { slug: "older", kind: "tictactoe", fill: null }, 1000);
    const both = list(older, { slug: "newer", kind: "tictactoe", fill: null }, 2000);
    const refreshed = list(both, { slug: "older", kind: "tictactoe", fill: null }, 3000);

    expect(openListings(refreshed, "tictactoe", 3000).map((r) => r.slug)).toEqual([
      "older",
      "newer",
    ]);
  });

  it("shows at most one page of Rooms, oldest first", () => {
    const many: Array<Listing> = Array.from({ length: OPEN_PAGE_SIZE + 5 }, (_, i) => ({
      slug: `room${i}`,
      kind: "tictactoe",
      listedAt: i,
      confirmedAt: i,
      fill: null,
    }));

    const open = openListings(many, "tictactoe", OPEN_PAGE_SIZE + 5);

    expect(open).toHaveLength(OPEN_PAGE_SIZE);
    expect(open[0]?.slug).toBe("room0");
  });

  it("hides a Listing that hasn't been confirmed within the TTL", () => {
    const listings = list([], { slug: "abc123", kind: "tictactoe", fill: null }, 1000);

    expect(openListings(listings, "tictactoe", 1000 + LISTING_TTL_MS)).toEqual([]);
  });

  it("keeps a refreshed Listing open past the first TTL, still waiting since it was listed", () => {
    const first = list([], { slug: "abc123", kind: "tictactoe", fill: null }, 1000);

    const refreshed = list(
      first,
      { slug: "abc123", kind: "tictactoe", fill: null },
      1000 + LISTING_TTL_MS - 1,
    );

    expect(openListings(refreshed, "tictactoe", 1000 + LISTING_TTL_MS)).toEqual([
      { slug: "abc123", kind: "tictactoe", waitingSince: 1000 },
    ]);
  });

  it("prunes only the Listings past their TTL", () => {
    const stale = list([], { slug: "stale", kind: "tictactoe", fill: null }, 1000);
    const both = list(stale, { slug: "fresh", kind: "tictactoe", fill: null }, 5000);

    expect(prune(both, 1000 + LISTING_TTL_MS).map((l) => l.slug)).toEqual(["fresh"]);
  });

  it("refuses a new Listing once the Lobby is full, keeping the ones it has", () => {
    const after = list(full, { slug: "latecomer", kind: "tictactoe", fill: null }, 2000);

    expect(after).toEqual(full);
  });

  it("still refreshes a Listing it already holds when full", () => {
    const after = list(full, { slug: "room0", kind: "tictactoe", fill: null }, 2000);

    expect(after.find((l) => l.slug === "room0")?.confirmedAt).toBe(2000);
  });

  it("doesn't count expired Listings towards the cap", () => {
    const after = list(
      full,
      { slug: "latecomer", kind: "tictactoe", fill: null },
      1000 + LISTING_TTL_MS,
    );

    expect(after.some((l) => l.slug === "latecomer")).toBe(true);
  });

  it("quick-matches the Room that has waited longest", () => {
    const older = list([], { slug: "older", kind: "tictactoe", fill: null }, 1000);
    const both = list(older, { slug: "newer", kind: "tictactoe", fill: null }, 2000);

    expect(quickMatch(both, "tictactoe", 3000)?.slug).toBe("older");
  });

  it("has no quick match when no Room is waiting", () => {
    expect(quickMatch([], "tictactoe", 1000)).toBeNull();
  });

  it("never quick-matches an expired Listing", () => {
    const stale = list([], { slug: "stale", kind: "tictactoe", fill: null }, 1000);

    expect(quickMatch(stale, "tictactoe", 1000 + LISTING_TTL_MS)).toBeNull();
  });

  it("shows a Royalty table's seat fill and queue", () => {
    const fill = { humanSeats: 4, queued: 2 };
    const listings = list([], { slug: "roy1", kind: "royalty", fill }, 1000);

    expect(openListings(listings, "royalty", 1000)).toEqual([
      { slug: "roy1", kind: "royalty", waitingSince: 1000, humanSeats: 4, queued: 2 },
    ]);
  });

  it("updates a Listing's seat fill when the Room re-tells it, keeping its waiting time", () => {
    const first = list(
      [],
      { slug: "roy1", kind: "royalty", fill: { humanSeats: 1, queued: 0 } },
      1000,
    );

    const again = list(
      first,
      { slug: "roy1", kind: "royalty", fill: { humanSeats: 3, queued: 0 } },
      2000,
    );

    expect(openListings(again, "royalty", 2000)).toEqual([
      { slug: "roy1", kind: "royalty", waitingSince: 1000, humanSeats: 3, queued: 0 },
    ]);
  });

  it("never quick-matches a Royalty table with no free Seat", () => {
    let listings = list(
      [],
      { slug: "full", kind: "royalty", fill: { humanSeats: 4, queued: 1 } },
      1000,
    );

    listings = list(
      listings,
      { slug: "open", kind: "royalty", fill: { humanSeats: 2, queued: 0 } },
      2000,
    );

    expect(quickMatch(listings, "royalty", 2000)?.slug).toBe("open");
    expect(quickMatch(delist(listings, "open"), "royalty", 2000)).toBeNull();
  });
});
