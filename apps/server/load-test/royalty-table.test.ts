import { describe, expect, it } from "vitest";

import type { Card } from "@projects/royalty/engine";

import { seededRng } from "./choices";
import { parseOptions } from "./options";
import type { RoyaltySnapshot } from "./room-socket";
import { countAccepted, leaveTable, movedOn, playTogether, waitPlan } from "./royalty-table";
import type { LeavingSocket } from "./royalty-table";
import { newStats } from "./stats";
import type { Run } from "./table";

function testRun(): Run {
  const parsed = parseOptions(["--kind", "royalty"], 1);

  if (!parsed.ok) {
    throw new Error(parsed.message);
  }

  return { options: parsed.options, stats: newStats(0), rng: seededRng(1), deadline: { at: 0 } };
}

const BOT = { kind: "bot", strategy: "easy" } as const;

function table(seated: boolean): RoyaltySnapshot {
  return {
    phase: "playing",
    gameNumber: 1,
    turn: 1,
    seats: ([0, 1, 2, 3] as const).map((seat) => ({
      seat,
      occupant: BOT,
      cardCount: 13,
      finished: false,
      passed: false,
    })),
    top: null,
    lastPlayer: null,
    log: [],
    titles: null,
    mySeat: seated ? 0 : null,
    myHand: null,
    queued: false,
  };
}

const tick = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

async function failing(): Promise<void> {
  await tick(5);
  throw new Error("boom");
}

// A socket that records what it was asked to send, and answers every intent.
function fakeSocket(seated: boolean): LeavingSocket & { sent: Array<string> } {
  const sent: Array<string> = [];

  return {
    sent,
    latest: table(seated),
    sendUntil: (intent) => {
      sent.push(intent.kind);

      return Promise.resolve({ ok: true });
    },
    leave: () => {
      sent.push("room.leave");

      return Promise.resolve({ ok: true });
    },
  };
}

describe("leaveTable", () => {
  it("gives a held Seat back before leaving the Room", async () => {
    const seated = fakeSocket(true);
    const watching = fakeSocket(false);

    await leaveTable(testRun(), [seated, watching]);

    expect(seated.sent).toEqual(["royalty.release_seat", "room.leave"]);
    expect(watching.sent).toEqual(["room.leave"]);
  });
});

describe("playTogether", () => {
  it("stops every loop when one fails, and waits for them before failing", async () => {
    const finished: Array<string> = [];
    let interrupted = false;

    const waiting = async (stop: { stopped: boolean }) => {
      while (!stop.stopped) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- polls the stop flag
        await tick(1);
      }

      finished.push("waiting");
    };

    await expect(
      playTogether([waiting, failing, waiting], () => {
        interrupted = true;
      }),
    ).rejects.toThrow("boom");

    expect(interrupted).toBe(true);
    expect(finished).toEqual(["waiting", "waiting"]);
  });

  it("reports the error that stopped the table, not a stopped player's", async () => {
    // Real players woken by interrupt() fail too; the first of them is listed first.
    const interrupts: Array<() => void> = [];

    const interrupted = () =>
      new Promise<void>((_, reject) => {
        interrupts.push(() => reject(new Error("table stopped")));
      });

    await expect(
      playTogether([interrupted, failing, interrupted], () => {
        for (const wake of interrupts) {
          wake();
        }
      }),
    ).rejects.toThrow("boom");
  });

  it("resolves when every loop ends on its own", async () => {
    await expect(playTogether([async () => {}, async () => {}], () => {})).resolves.toBeUndefined();
  });
});

describe("waitPlan", () => {
  it("waits a whole turn while the run has longer left", () => {
    expect(waitPlan(0, 100_000, 30_000)).toEqual({ timeoutMs: 30_000, endsRun: false });
  });

  it("treats a wait cut short by the deadline as the run ending, not a timeout", () => {
    expect(waitPlan(0, 5000, 30_000)).toEqual({ timeoutMs: 5000, endsRun: true });
  });
});

type TributeView = NonNullable<RoyaltySnapshot["tribute"]>;

describe("movedOn", () => {
  const kingAsks: TributeView = {
    role: "king",
    whoseAsk: 0,
    target: 3,
    step: "ask",
    asksUsed: 0,
    askCap: 4,
    cardsToReceive: 2,
    returnsRemaining: 0,
    previousAttempts: [],
  };

  const after = (tribute: Partial<TributeView>): RoyaltySnapshot => ({
    ...table(true),
    phase: "tribute",
    turn: null,
    tribute: { ...kingAsks, ...tribute },
  });

  const asking = after({});

  it("sees an ask land as a hit or miss in the attempts", () => {
    expect(movedOn(asking)(asking)).toBe(false);
    expect(
      movedOn(asking)(
        after({ asksUsed: 1, previousAttempts: [{ rank: "2", suit: "H", hit: false }] }),
      ),
    ).toBe(true);
  });

  it("sees a return land as the Queen's tribute or the next deal", () => {
    const returning = after({ step: "return", returnsRemaining: 2 });

    expect(movedOn(returning)(after({ role: "queen", whoseAsk: 1, target: 2 }))).toBe(true);
    expect(movedOn(returning)({ ...table(true), gameNumber: 2, tribute: null })).toBe(true);
  });
});

describe("countAccepted", () => {
  const three: Card = { rank: 3, suit: "H" };
  const cards = [three];

  it("counts plays and passes as Human moves, like Grafana's royalty.moves", () => {
    const stats = newStats(0);

    expect(countAccepted(stats, { kind: "royalty.pass", payload: {} }, 5)).toBe(false);
    countAccepted(stats, { kind: "royalty.play_hand", payload: { cards: [...cards] } }, 5);

    expect(stats.movesAccepted).toBe(2);
    expect(stats.royalty.passes).toBe(1);
  });

  it("counts Tribute steps only on their own line", () => {
    const stats = newStats(0);

    countAccepted(stats, { kind: "royalty.tribute_ask", payload: { card: three } }, 5);
    countAccepted(stats, { kind: "royalty.tribute_return", payload: { cards: [...cards] } }, 5);

    expect(stats.movesAccepted).toBe(0);
    expect(stats.royalty).toMatchObject({ tributeAsks: 1, tributeReturns: 1 });
  });

  it("says when a play empties the hand", () => {
    expect(
      countAccepted(newStats(0), { kind: "royalty.play_hand", payload: { cards: [...cards] } }, 1),
    ).toBe(true);
  });
});
