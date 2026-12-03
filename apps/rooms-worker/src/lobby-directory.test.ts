import { describe, expect, it } from "vitest";

import { delist, list, OPEN_PAGE_SIZE, openListings } from "./lobby-directory";
import type { Listing } from "./lobby-directory";

describe("Lobby directory", () => {
  it("shows a listed Room as open for its kind", () => {
    const listings = list([], { slug: "abc123", kind: "tictactoe" }, 1000);

    expect(openListings(listings, "tictactoe")).toEqual([
      { slug: "abc123", kind: "tictactoe", waitingSince: 1000 },
    ]);
  });

  it("keeps a Room's original waiting time when it is listed again", () => {
    const first = list([], { slug: "abc123", kind: "tictactoe" }, 1000);
    const refreshed = list(first, { slug: "abc123", kind: "tictactoe" }, 5000);

    expect(openListings(refreshed, "tictactoe")).toEqual([
      { slug: "abc123", kind: "tictactoe", waitingSince: 1000 },
    ]);
  });

  it("drops a delisted Room", () => {
    const listed = list([], { slug: "abc123", kind: "tictactoe" }, 1000);

    expect(openListings(delist(listed, "abc123"), "tictactoe")).toEqual([]);
  });

  it("lists the longest-waiting Room first, even after it is refreshed", () => {
    const older = list([], { slug: "older", kind: "tictactoe" }, 1000);
    const both = list(older, { slug: "newer", kind: "tictactoe" }, 2000);
    const refreshed = list(both, { slug: "older", kind: "tictactoe" }, 3000);

    expect(openListings(refreshed, "tictactoe").map((r) => r.slug)).toEqual(["older", "newer"]);
  });

  it("shows at most one page of Rooms, oldest first", () => {
    const many: Array<Listing> = Array.from({ length: OPEN_PAGE_SIZE + 5 }, (_, i) => ({
      slug: `room${i}`,
      kind: "tictactoe",
      listedAt: i,
      confirmedAt: i,
    }));

    const open = openListings(many, "tictactoe");

    expect(open).toHaveLength(OPEN_PAGE_SIZE);
    expect(open[0]?.slug).toBe("room0");
  });
});
