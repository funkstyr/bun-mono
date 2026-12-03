import { describe, expect, it } from "vitest";

import type { RoomSignal } from "@projects/room-protocol/room-kind";

import { RoyaltyTable } from "./room-kind/_table-harness";
import { royaltyReducer } from "./room-kind/reducer";
import { isRoyaltySignal, royaltySignals } from "./room-signals";

function seatedTable(): RoyaltyTable {
  const table = new RoyaltyTable();

  table.claim("u1");
  table.deal(42);

  return table;
}

function newSignals(table: RoyaltyTable, act: () => void): Array<RoomSignal> {
  const before = table.signals.length;

  act();

  return table.signals.slice(before);
}

function humanTurn(table: RoyaltyTable): boolean {
  return table.state.game?.turn === 0;
}

describe("royaltySignals", () => {
  it("a deal emits game_started and one seat_dealt per human Seat", () => {
    const table = new RoyaltyTable();

    table.claim("u1");

    const signals = newSignals(table, () => table.deal(42));

    expect(signals).toEqual([
      { kind: "game_started" },
      { kind: "royalty.seat_dealt", seat: 0, playerId: "u1", gameNumber: 1, humanSeats: 1 },
    ]);
  });

  it("a human move emits one royalty.move; a bot move emits none", () => {
    const table = seatedTable();

    table.stepUntil((t) => !humanTurn(t));
    expect(newSignals(table, () => table.step())).toEqual([]);

    table.stepUntil(humanTurn);

    const [move, ...rest] = newSignals(table, () => table.step());

    expect(rest).toEqual([]);
    expect(move).toMatchObject({
      kind: "royalty.move",
      seat: 0,
      playerId: "u1",
      decisionMs: 1000,
      gameNumber: 1,
      humanSeats: 1,
    });
  });

  it("the deciding move emits four seat_results, game_finished and game_archived", () => {
    const table = seatedTable();

    table.playOut();

    const kinds = table.signals.map((signal) => signal.kind);

    expect(kinds.filter((kind) => kind === "royalty.seat_result")).toHaveLength(4);
    expect(kinds.slice(-2)).toEqual(["game_finished", "royalty.game_archived"]);

    const mine = table.signals.find(
      (signal) => signal.kind === "royalty.seat_result" && signal.seat === 0,
    );

    const myMoves = table.signals.filter((signal) => signal.kind === "royalty.move");

    expect(mine).toMatchObject({
      occupant: "human",
      finishedBy: "human",
      playerId: "u1",
      strategy: null,
      moves: myMoves.length,
      durationMs: table.now - 2000,
    });
  });

  it("a human who leaves mid-Game is occupant human, finishedBy bot", () => {
    const table = seatedTable();

    table.stepUntil(humanTurn);
    table.step();

    const left = newSignals(table, () => table.release("u1"));

    expect(left).toEqual([
      expect.objectContaining({ kind: "royalty.seat_vacated", seat: 0, playerId: "u1" }),
    ]);

    table.playOut();

    const mine = table.signals.find(
      (signal) => signal.kind === "royalty.seat_result" && signal.seat === 0,
    );

    expect(mine).toMatchObject({ occupant: "human", finishedBy: "bot", moves: 1 });
  });

  it("after rehydrate mid-Game the next human move times from the last replayed event", () => {
    const table = seatedTable();

    table.stepUntil(humanTurn);

    const lastTs = table.events.at(-1)?.ts ?? 0;

    const initial = royaltyReducer.initialState({
      id: "r",
      slug: "s",
      kind: "royalty",
      name: null,
      createdBy: "a",
      createdAt: 0,
    });

    const woken = new RoyaltyTable(royaltyReducer.rehydrate(initial, table.durableEvents()));

    woken.now = lastTs + 2000;

    const signals = newSignals(woken, () => woken.step());

    expect(signals).toEqual([expect.objectContaining({ kind: "royalty.move", decisionMs: 3000 })]);
  });

  it("a Game nobody was dealt into reports only game_finished at its end", () => {
    const table = new RoyaltyTable();

    table.deal(42);
    table.playOut();

    const kinds = table.signals.map((signal) => signal.kind);

    expect(kinds).toEqual(["game_started", "game_finished"]);
  });

  it("an unchanged state signals nothing", () => {
    const table = seatedTable();

    expect(royaltySignals(table.state, table.state)).toEqual([]);
  });
});

describe("isRoyaltySignal", () => {
  it("picks Royalty's own signals out of every kind's", () => {
    const table = seatedTable();
    const kinds = table.signals.filter((s) => isRoyaltySignal(s)).map((s) => s.kind);

    expect(kinds).toContain("royalty.seat_dealt");
    expect(kinds).not.toContain("game_started");
    expect(isRoyaltySignal({ kind: "tictactoe.moved" })).toBe(false);
  });
});
