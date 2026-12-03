import { dealGame, finalTitles, gameIsOver } from "./engine";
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

  return {
    ...reset,
    session: {
      ...s.session,
      seed,
      game: dealGame(seed, "three-of-clubs-holder"),
      tribute: null,
      titlesFromLastGame: null,
    },
  };
}

// Closes the session and opens its summary. A Game that ended but wasn't scored yet
// (the session ended during the pause before tribute) is scored first.
export function endSession(s: HookState): HookState {
  if (s.session === null) {
    return { ...s, lastPassEvent: null };
  }

  let finalLifetime = s.lifetime;
  let finalSession = s.session;

  if (
    finalSession.tribute === null &&
    finalSession.titlesFromLastGame === null &&
    gameIsOver(finalSession.game)
  ) {
    const titles = finalTitles(finalSession.game);

    if (titles !== null && finalSession.humanSeat !== null) {
      const result = scoreGameOver(
        finalLifetime,
        finalSession.sessionRoleCounts,
        finalSession.humanSeat,
        titles,
      );

      finalLifetime = result.lifetime;
      finalSession = {
        ...finalSession,
        titlesFromLastGame: titles,
        sessionRoleCounts: result.sessionRoleCounts,
      };
    }
  }

  return {
    lifetime: finalLifetime,
    session: null,
    lastPassEvent: null,
    sessionSummary: summarizeSession(finalSession),
  };
}
