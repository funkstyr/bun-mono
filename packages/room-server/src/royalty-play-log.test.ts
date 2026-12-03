import { describe, expect, it } from "vitest";

import { makeRoom } from "./_room-actor-test-utils";
import { RoyaltyTable } from "./_royalty-test-utils";
import { royaltyReducer } from "./royalty-reducer";

const SEED = 7;

function seatedTable(): RoyaltyTable {
  const table = new RoyaltyTable();

  table.claim("u1");
  table.deal(SEED);

  return table;
}

describe("play log", () => {
  it("a deal starts a GameLog with the dealt seating and its start time", () => {
    const table = seatedTable();
    const game = table.state.playLog.game;

    expect(game).toMatchObject({ gameNumber: 1, seed: SEED, startedAt: 2000 });
    expect(game?.dealt).toEqual([
      { kind: "human", playerId: "u1" },
      { kind: "bot", strategy: "hard" },
      { kind: "bot", strategy: "hard" },
      { kind: "bot", strategy: "hard" },
    ]);
    expect(game?.moves).toEqual([]);
  });

  it("moves record who moved, lead or beat, decision time and cards left", () => {
    const table = seatedTable();

    table.step();
    table.step();

    const [first, second] = table.state.playLog.game?.moves ?? [];

    expect(first).toMatchObject({ action: "play", phase: "lead", decisionMs: 1000, ts: 3000 });
    expect(first?.cardsLeftAfter).toBe(13 - (first?.cards.length ?? 0));
    expect(first?.by).toBe(first?.seat === 0 ? "human" : "bot");
    expect(second).toMatchObject({ phase: "beat", decisionMs: 1000 });
  });

  it("a human's own moves are logged as by human", () => {
    const table = seatedTable();

    table.stepUntil((t) => (t.state.playLog.game?.moves ?? []).some((m) => m.seat === 0));

    const mine = table.state.playLog.game?.moves.filter((m) => m.seat === 0) ?? [];

    expect(mine.map((m) => m.by)).toEqual(["human"]);
  });

  it("a human Seat turning bot mid-Game logs a vacate", () => {
    const table = seatedTable();

    table.step();
    table.step();
    table.step();

    const held = table.state.game?.players[0].hand.length;

    table.release("u1");

    expect(table.state.playLog.game?.vacates).toEqual([
      { seat: 0, playerId: "u1", moveIndex: 3, cardsLeft: held, ts: table.now },
    ]);
  });

  it("rehydrate rebuilds the same play log as live handling", () => {
    const table = seatedTable();

    table.step();
    table.step();
    table.release("u1");
    table.playOut();

    const initial = royaltyReducer.initialState({ ...makeRoom(), kind: "royalty" });
    const rebuilt = royaltyReducer.rehydrate(initial, table.durableEvents());

    expect(rebuilt.playLog).toEqual(table.state.playLog);
  });

  it("rehydrate rebuilds the play log across Games and a Player seated at the deal", () => {
    const table = seatedTable();

    table.playOut();
    table.claim("u2");
    table.deal(SEED + 1);
    table.step();
    table.step();

    const initial = royaltyReducer.initialState({ ...makeRoom(), kind: "royalty" });
    const rebuilt = royaltyReducer.rehydrate(initial, table.durableEvents());

    expect(rebuilt.playLog).toEqual(table.state.playLog);
    expect(rebuilt.playLog.game?.gameNumber).toBe(2);
    expect(rebuilt.playLog.game?.dealt.filter((slot) => slot.kind === "human")).toHaveLength(2);

    const woken = new RoyaltyTable(rebuilt);

    woken.now = table.now;
    woken.step();

    expect(woken.signals.some((signal) => signal.kind === "royalty.seat_dealt")).toBe(false);
  });
});
