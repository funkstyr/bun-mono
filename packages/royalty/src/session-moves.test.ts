import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { seedMathRandom } from "./_test-utils";
import { nextBotStep } from "./bot-pacing";
import { gameIsOver } from "./engine";
import { endSession, restartSession } from "./session-moves";
import { emptyLifetime } from "./storage";
import { newPlaySession, newWatchSession } from "./use-game-helpers";
import type { HookState } from "./use-game-helpers";

const MAX_STEPS = 2000;

// Seeded deals: which Title each Seat ends on decides which of scoring's and
// bot-pacing's paths run, so an unseeded deal changes coverage between runs.
beforeEach(() => {
  seedMathRandom(1);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function stateOf(session: HookState["session"]): HookState {
  return {
    session,
    lifetime: emptyLifetime(),
    lastPassEvent: { seat: 1, key: 3 },
    sessionSummary: null,
  };
}

// Bots play every Seat until the Game ends, short of scoring it.
function atGameOver(humanSeat: 0 | 1 | 2 | 3): HookState {
  const bots = newWatchSession();
  let s = stateOf(bots);

  for (let i = 0; i < MAX_STEPS && s.session !== null && !gameIsOver(s.session.game); i++) {
    const step = nextBotStep(s.session);

    if (step === null) {
      break;
    }

    s = step.advance(s, 7);
  }

  return { ...s, session: { ...s.session!, humanSeat } };
}

describe("restartSession", () => {
  it("deals a new Game in play mode, keeping the seat and session counts", () => {
    const session = newPlaySession();
    const s = stateOf(session);

    const next = restartSession(s, "play", 99, newPlaySession());

    expect(next.session?.humanSeat).toBe(session.humanSeat);
    expect(next.session?.gameCount).toBe(session.gameCount);
    expect(next.session?.seed).toBe(99);
    expect(next.session?.game).not.toBe(session.game);
    expect(next.lastPassEvent).toBeNull();
  });

  it("starts the given fresh session in watch mode", () => {
    const fresh = newWatchSession();

    expect(restartSession(stateOf(newWatchSession()), "watch", 99, fresh).session).toBe(fresh);
  });
});

describe("endSession", () => {
  it("closes the session and opens its summary", () => {
    const session = newPlaySession();

    const next = endSession(stateOf(session));

    expect(next.session).toBeNull();
    expect(next.sessionSummary).toEqual({
      gamesPlayed: session.gameCount,
      roleCounts: session.sessionRoleCounts,
    });
  });

  it("scores a Game that ended but wasn't scored yet", () => {
    const next = endSession(atGameOver(0));

    expect(next.lifetime.gamesPlayed).toBe(1);
    expect(next.sessionSummary?.gamesPlayed).toBe(1);
  });

  it("only clears the pass indicator when there's no session", () => {
    const next = endSession(stateOf(null));

    expect(next.lastPassEvent).toBeNull();
    expect(next.sessionSummary).toBeNull();
  });
});
