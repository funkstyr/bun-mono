import { describe, expect, it } from "vitest";

import { ROOM_BETWEEN_GAMES_MS, WATCH_BETWEEN_GAMES_MS } from "../engine";
import { RoyaltyTable } from "./_table-harness";
import { royaltyBotDriver } from "./bot-driver";
import type { RoyaltyState } from "./reducer";

const CONTEXT = { random: () => 0.5, nextIntentId: () => "t" };

function nextAction(state: RoyaltyState): string | null {
  const tick = royaltyBotDriver.next(state, CONTEXT);

  if (tick === null) {
    return null;
  }

  return tick.intent.kind === "royalty.bot_tick" ? tick.intent.payload.action : tick.intent.kind;
}

// Alice seated through one whole Game, bots in the other three.
function afterOneGame(): RoyaltyTable {
  const table = new RoyaltyTable();

  table.claim("alice");
  table.deal(1);
  table.playOut();

  return table;
}

describe("royaltyBotDriver — dealing", () => {
  it("deals the next Game while a Player holds a Seat", () => {
    expect(nextAction(afterOneGame().state)).toBe("deal");
  });

  it("waits ROOM_BETWEEN_GAMES_MS (about 6s, longer than Watch) before dealing the next Game", () => {
    const tick = royaltyBotDriver.next(afterOneGame().state, CONTEXT);

    expect(tick?.delayMs).toBe(ROOM_BETWEEN_GAMES_MS);
    expect(ROOM_BETWEEN_GAMES_MS).toBe(6000);
    expect(ROOM_BETWEEN_GAMES_MS).toBeGreaterThan(WATCH_BETWEEN_GAMES_MS);
  });

  it("deals the first Game of a started Room at once", () => {
    const table = new RoyaltyTable();

    table.send({ kind: "royalty.start", payload: {} }, "alice");

    expect(royaltyBotDriver.next(table.state, CONTEXT)?.delayMs).toBe(0);
  });

  it("deals nothing more once no Player holds a Seat, so bots don't play on for watchers", () => {
    const table = afterOneGame();

    table.release("alice");

    expect(nextAction(table.state)).toBeNull();
  });

  it("deals the next Game for a Player who queued mid-Game at a table of bots", () => {
    const table = new RoyaltyTable();

    table.send({ kind: "royalty.start", payload: {} }, "alice");
    table.deal(1);
    table.claim("bob");
    table.playOut();

    expect(table.state.queue).toEqual(["bob"]);
    expect(nextAction(table.state)).toBe("deal");
  });

  it("deals the first Game of a started Room with nobody seated, for watchers", () => {
    const table = new RoyaltyTable();

    table.send({ kind: "royalty.start", payload: {} }, "alice");

    expect(nextAction(table.state)).toBe("deal");
  });

  it("finishes the Game in progress after the last Player leaves", () => {
    const table = new RoyaltyTable();

    table.claim("alice");
    table.deal(1);
    table.release("alice");

    expect(nextAction(table.state)).not.toBeNull();
  });

  it("deals again once a Player sits back down", () => {
    const table = afterOneGame();

    table.release("alice");
    table.claim("bob");

    expect(nextAction(table.state)).toBe("deal");
  });
});
