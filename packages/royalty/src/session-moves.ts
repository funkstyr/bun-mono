import { dealGame, finalTitles, gameIsOver } from "./engine";
import type { LifetimeBlob } from "./lifetime";
import { scoreGameOver, summarizeSession } from "./scoring";
import type { SessionBlob } from "./storage";
import type { HookState } from "./use-game-helpers";

// Deals a new Game. Play mode keeps the session (seat, counts, strategies);
// watch mode, or no session at all, starts over with `freshSession`.
export function restartSession(
  s: HookState,
  mode: "play" | "watch",
  seed: number,
  freshSession: SessionBlob,
): HookState {
  const reset = { ...s, lastPassEvent: null, sessionSummary: null };

  if (mode === "watch" || s.session === null) {
    return { ...reset, session: freshSession };
  }

  // A Game played to the end counts even when the Player restarts from its
  // results, so the redeal is the next Game, as Next game's would be.
  const pending = scorePendingGame(s.lifetime, s.session);

  return {
    ...reset,
    lifetime: pending.lifetime,
    session: {
      ...pending.session,
      gameCount: pending.scored ? s.session.gameCount + 1 : s.session.gameCount,
      seed,
      game: dealGame(seed, "three-of-clubs-holder"),
      tribute: null,
      titlesFromLastGame: null,
    },
  };
}

// Closes the session and opens its summary. A Game that ended but wasn't scored
// yet (the Player is still reading its results) is scored first.
export function endSession(s: HookState): HookState {
  if (s.session === null) {
    return { ...s, lastPassEvent: null };
  }

  const pending = scorePendingGame(s.lifetime, s.session);

  return {
    lifetime: pending.lifetime,
    session: null,
    lastPassEvent: null,
    sessionSummary: summarizeSession(pending.session),
  };
}

type PendingScore = { lifetime: LifetimeBlob; session: SessionBlob; scored: boolean };

// Scores the Game when it is over and not scored yet. Scoring and starting the
// Tribute happen in one step (scoreAndStartTribute), so "over, with no Tribute"
// means "not scored". titlesFromLastGame can't tell: from Game 2 on it still
// holds the previous Game's titles.
function scorePendingGame(lifetime: LifetimeBlob, session: SessionBlob): PendingScore {
  const unchanged = { lifetime, session, scored: false };

  if (session.tribute !== null || !gameIsOver(session.game) || session.humanSeat === null) {
    return unchanged;
  }

  const titles = finalTitles(session.game);

  if (titles === null) {
    return unchanged;
  }

  const result = scoreGameOver(lifetime, session.sessionRoleCounts, session.humanSeat, titles);

  return {
    lifetime: result.lifetime,
    session: {
      ...session,
      titlesFromLastGame: titles,
      sessionRoleCounts: result.sessionRoleCounts,
    },
    scored: true,
  };
}
