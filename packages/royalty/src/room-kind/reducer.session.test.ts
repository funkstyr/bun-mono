import { describe, expect, it } from "vitest";

import { royaltyRoomKind } from "../room";
import { RoyaltyTable } from "./_table-harness";
import { royaltyBotDriver } from "./bot-driver";
import { royaltyReducer } from "./reducer";
import { royaltyTable } from "./table";

// The harness's Room was created by alice: she is its host.
const HOST = "alice";

function close(table: RoyaltyTable, from: string): ReturnType<RoyaltyTable["send"]> {
  return table.send({ kind: "royalty.close_room", payload: {} }, from);
}

// Alice in a Seat through `games` whole Games (bots in the other three).
function alicePlayed(games: number): RoyaltyTable {
  const table = new RoyaltyTable();

  table.claim(HOST);

  for (let game = 1; game <= games; game++) {
    if (game === 1) {
      table.deal(game);
    } else {
      table.dealAndTribute(game);
    }

    table.playOut();
  }

  return table;
}

function titleCount(table: RoyaltyTable): number {
  const summary = royaltyTable(table.state, HOST).closed;

  if (summary === null || summary === undefined) {
    throw new Error("the Room isn't closed");
  }

  const { king, queen, third, joker } = summary.roleCounts;

  return king + queen + third + joker;
}

describe("royalty reducer — closing the Room", () => {
  it("refuses close_room from anyone but the host", () => {
    const table = new RoyaltyTable();

    expect(close(table, "bob")).toEqual({ ok: false, reason: "not_host" });
    expect(royaltyTable(table.state, "bob").closed ?? null).toBeNull();
  });

  it("closes the Room for the host with a durable room.closed", () => {
    const table = new RoyaltyTable();

    const result = close(table, HOST);

    expect(result.ok).toBe(true);
    expect(table.events.map((e) => [e.kind, e.durable])).toEqual([["room.closed", true]]);
  });

  it("tells only the host that they're the host", () => {
    const table = new RoyaltyTable();

    expect(royaltyTable(table.state, HOST).host).toBe(true);
    expect(royaltyTable(table.state, "bob").host).toBe(false);
    expect(royaltyTable(table.state, null).host).toBe(false);
  });

  it("refuses every intent once closed, and the bots stop", () => {
    const table = alicePlayed(1);

    close(table, HOST);

    expect(table.send({ kind: "royalty.claim_seat", payload: {} }, "bob")).toEqual({
      ok: false,
      reason: "room_closed",
    });
    expect(close(table, HOST)).toEqual({ ok: false, reason: "room_closed" });
    expect(royaltyBotDriver.next(table.state, { random: () => 0.5, nextIntentId: () => "t" })).toBe(
      null,
    );
  });

  it("delists a closed Room: it has no open Seat", () => {
    const table = new RoyaltyTable();

    close(table, HOST);

    expect(royaltyRoomKind.hasOpenSeat?.(table.state)).toBe(false);
  });
});

describe("royalty reducer — the session summary", () => {
  it("shows each viewer their own Games and titles in the Room", () => {
    const table = alicePlayed(2);

    close(table, HOST);

    expect(royaltyTable(table.state, HOST).closed?.gamesPlayed).toBe(2);
    expect(titleCount(table)).toBe(2);
  });

  it("shows zero Games to a viewer who never finished one in a Seat", () => {
    const table = alicePlayed(1);

    close(table, HOST);

    expect(royaltyTable(table.state, null).closed).toEqual({
      gamesPlayed: 0,
      roleCounts: { king: 0, queen: 0, third: 0, joker: 0 },
    });
  });

  it("carries the running tally on each game_ended", () => {
    const table = alicePlayed(2);

    const ended = table.events.filter((e) => e.kind === "royalty.game_ended");

    expect(ended.map((e) => e.payload)).toMatchObject([
      { session: { games: 1, players: [{ userId: HOST }] } },
      { session: { games: 2, players: [{ userId: HOST }] } },
    ]);
  });

  it("keeps counting every Game after the log has pruned the early ones", () => {
    const table = alicePlayed(3);

    close(table, HOST);

    // The log's cap dropped everything before Game 3's deal.
    const log = table.durableEvents();
    const lastDeal = log.findLastIndex((e) => e.kind === "royalty.tribute_started");
    const rebuilt = royaltyReducer.rehydrate(new RoyaltyTable().state, log.slice(lastDeal));

    expect(royaltyTable(rebuilt, HOST).closed).toEqual(royaltyTable(table.state, HOST).closed);
    expect(royaltyTable(rebuilt, HOST).closed?.gamesPlayed).toBe(3);
  });
});
