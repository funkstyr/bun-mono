import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { seedMathRandom } from "../_test-utils";
import { nextBotStep } from "../bot-pacing";
import { emptyLifetime } from "../lifetime";
import { newWatchSession } from "../use-game-helpers";
import type { HookState } from "../use-game-helpers";
import { humanAsk, humanReturn, tributeViewOf } from "./tribute-moves";

const MAX_STEPS = 2000;

// Seeded deals: the hands decide which tribute and bot-pacing paths run, so
// an unseeded deal changes coverage between runs.
beforeEach(() => {
  seedMathRandom(1);
});

afterEach(() => {
  vi.restoreAllMocks();
});

// Four bots play a whole Game; returns the table as tribute opens, with the
// King's seat handed to a human.
function atTributeWithHumanKing(): HookState {
  let s: HookState = {
    session: newWatchSession(),
    lifetime: emptyLifetime(),
    lastPassEvent: null,
    sessionSummary: null,
  };

  for (let i = 0; i < MAX_STEPS && s.session?.tribute === null; i++) {
    const step = nextBotStep(s.session);

    if (step === null) {
      break;
    }

    s = step.advance(s, 7);
  }

  const session = s.session;

  if (!session?.tribute) {
    throw new Error("the Game never reached tribute");
  }

  const king = session.tribute.king.asker;

  return {
    ...s,
    session: { ...session, humanSeat: king, strategies: { ...session.strategies, [king]: null } },
  };
}

describe("tributeViewOf", () => {
  it("shows the King's tribute first, with the asker's and target's hands", () => {
    const s = atTributeWithHumanKing();
    const view = tributeViewOf(s.session!.tribute!);

    expect(view?.role).toBe("king");
    expect(view?.current).toBe(s.session!.tribute!.king);
    expect(view?.askerHand.length).toBeGreaterThan(0);
    expect(view?.targetHand.length).toBeGreaterThan(0);
  });
});

describe("tributeViewOf's hands", () => {
  it("are the next deal's, with a hit already in the King's hand", () => {
    const s = atTributeWithHumanKing();
    const { asker, target } = s.session!.tribute!.king;
    const card = tributeViewOf(s.session!.tribute!)!.targetHand[0]!;

    const view = tributeViewOf(humanAsk(s, card).session!.tribute!)!;

    expect(view.hands[asker]).toContainEqual(card);
    expect(view.hands[target]).not.toContainEqual(card);
    expect(view.hands[asker]).toHaveLength(14);
    expect(view.hands[target]).toHaveLength(12);
  });
});

describe("humanAsk", () => {
  it("records the human King's ask", () => {
    const s = atTributeWithHumanKing();
    const card = tributeViewOf(s.session!.tribute!)!.targetHand[0]!;

    const next = humanAsk(s, card);
    const king = next.session!.tribute!.king;

    expect(king.received).toContainEqual(card);
  });

  it("ignores an ask when the human isn't the one asking", () => {
    const s = atTributeWithHumanKing();
    const card = tributeViewOf(s.session!.tribute!)!.targetHand[0]!;

    const notAsking = {
      ...s,
      session: { ...s.session!, humanSeat: s.session!.tribute!.king.target },
    };

    expect(humanAsk(notAsking, card)).toBe(notAsking);
  });
});

describe("humanReturn", () => {
  it("ignores a return while the King is still asking", () => {
    const s = atTributeWithHumanKing();
    const card = tributeViewOf(s.session!.tribute!)!.askerHand[0]!;

    expect(humanReturn(s, [card])).toBe(s);
  });
});
