import { describe, expect, it } from "vitest";

import { royaltyRoomKind } from "../room";
import { RoyaltyTable } from "./_table-harness";
import { royaltyReducer } from "./reducer";
import { royaltyTable } from "./table";

// The harness's Room was created by alice: she is its host.
const HOST = "alice";

const NEXT = "Kq7mZp2rTx";

function close(table: RoyaltyTable): void {
  table.send({ kind: "royalty.close_room", payload: {} }, HOST);
}

function playAgain(table: RoyaltyTable, from: string, nextSlug = NEXT) {
  return table.send({ kind: "royalty.play_again", payload: { nextSlug } }, from);
}

function closedTable(): RoyaltyTable {
  const table = new RoyaltyTable();

  close(table);

  return table;
}

describe("royalty reducer — Play again", () => {
  it("points every viewer at the host's next Room with a durable room.next", () => {
    const table = closedTable();

    expect(playAgain(table, HOST).ok).toBe(true);
    expect(table.events.at(-1)).toMatchObject({
      kind: "room.next",
      payload: { slug: NEXT },
      from: HOST,
      durable: true,
    });

    for (const viewer of [HOST, "bob", null]) {
      expect(royaltyTable(table.state, viewer).nextRoom).toBe(NEXT);
    }
  });

  it("has no next Room until the host plays again", () => {
    expect(royaltyTable(closedTable().state, "bob").nextRoom).toBeNull();
  });

  it("refuses Play again from anyone but the host", () => {
    const table = closedTable();

    expect(playAgain(table, "bob")).toEqual({ ok: false, reason: "not_host" });
    expect(royaltyTable(table.state, "bob").nextRoom).toBeNull();
  });

  it("refuses Play again while the Room is still open", () => {
    const table = new RoyaltyTable();

    expect(playAgain(table, HOST)).toEqual({ ok: false, reason: "room_not_closed" });
  });

  it("takes Play again once: the next Room never changes", () => {
    const table = closedTable();

    playAgain(table, HOST);

    expect(playAgain(table, HOST, "Zz9yXw8vUt")).toEqual({ ok: false, reason: "next_room_set" });
    expect(royaltyTable(table.state, HOST).nextRoom).toBe(NEXT);
  });

  it("still refuses everything else once closed", () => {
    const table = closedTable();

    playAgain(table, HOST);

    expect(table.send({ kind: "royalty.claim_seat", payload: {} }, "bob")).toEqual({
      ok: false,
      reason: "room_closed",
    });
  });

  it("rebuilds the next Room from the log, so a reconnecting viewer learns it", () => {
    const table = closedTable();

    playAgain(table, HOST);

    const rebuilt = royaltyReducer.rehydrate(new RoyaltyTable().state, table.durableEvents());

    expect(royaltyTable(rebuilt, "bob").nextRoom).toBe(NEXT);
    expect(royaltyTable(rebuilt, "bob").closed).not.toBeNull();
  });
});

describe("royalty Room kind — Play again's send budget", () => {
  it("counts Play again as a game action", () => {
    const budget = royaltyRoomKind.intentPolicy?.rateLimits?.find(
      (limit) => limit.reason === "rate_limit_game_action",
    );

    expect(budget?.intentKinds).toContain("royalty.play_again");
  });
});
