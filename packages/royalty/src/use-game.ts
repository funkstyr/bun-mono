import { useCallback, useEffect, useMemo, useState } from "react";

import { decide } from "./bot";
import {
  applyPlay,
  askCard,
  BETWEEN_GAMES_MS,
  BOT_ASK_MS,
  BOT_PASS_MS,
  BOT_PLAY_MS,
  BOT_RETURN_MS,
  classifyHand,
  dealGame,
  finalizeTribute,
  finalTitles,
  freshDealFor,
  gameIsOver,
  returnCards,
  startKingTribute,
  startQueenTribute,
} from "./engine";
import type { Card, GameState, Seat, Title, TributeState } from "./engine";
import { scoreGameOver, summarizeSession } from "./scoring";
import { emptyLifetime, save } from "./storage";
import type { LifetimeBlob, RoleCounts, SessionSummary } from "./storage";
import type { StrategyName } from "./strategy";
import {
  currentRoleAndTribute,
  effectiveAskerHand,
  effectiveTargetHand,
  loadInitial,
  newPlaySession,
  newWatchSession,
  randomSeed,
  withTributeUpdated,
} from "./use-game-helpers";
import type { RoyaltyState } from "./use-game-helpers";

export type PassEvent = { seat: Seat; key: number };

export type UseRoyaltyGameOptions = {
  mode: "play" | "watch";
};

export type TributeView = {
  king: TributeState;
  queen: TributeState;
  current: TributeState;
  role: "king" | "queen";
  askerHand: ReadonlyArray<Card>;
  targetHand: ReadonlyArray<Card>;
};

export type ActiveSession = {
  humanSeat: Seat | null;
  gameCount: number;
  sessionRoleCounts: RoleCounts;
};

export type UseRoyaltyGameResult = {
  session: ActiveSession | null;
  game: GameState | null;
  finishedTitles: Record<Seat, Title> | null;
  humanSeat: Seat | null;
  lifetime: LifetimeBlob;
  lastPassEvent: PassEvent | null;
  tribute: TributeView | null;
  sessionSummary: SessionSummary | null;
  onPlay: (cards: ReadonlyArray<Card>) => void;
  onPass: () => void;
  onAsk: (card: Card) => void;
  onReturn: (cards: ReadonlyArray<Card>) => void;
  onEndSession: () => void;
  dismissSessionSummary: () => void;
  startSession: (tier?: StrategyName) => void;
  restart: () => void;
};

type HookState = RoyaltyState & {
  lastPassEvent: PassEvent | null;
  sessionSummary: SessionSummary | null;
};

function initialHookState(mode: UseRoyaltyGameOptions["mode"]): HookState {
  return { ...loadInitial(mode), lastPassEvent: null, sessionSummary: null };
}

function nextPassEvent(previous: PassEvent | null, seat: Seat): PassEvent {
  return { seat, key: (previous?.key ?? 0) + 1 };
}

export function useRoyaltyGame(
  options: UseRoyaltyGameOptions = { mode: "play" },
): UseRoyaltyGameResult {
  const { mode } = options;
  const [state, setState] = useState<HookState>(() => initialHookState(mode));

  const { session, lifetime, lastPassEvent, sessionSummary } = state;

  useEffect(() => {
    if (mode === "watch") {
      return;
    }

    save({ schemaVersion: 1, currentSession: session, lifetime });
  }, [mode, session, lifetime]);

  const humanSeat = session?.humanSeat ?? null;
  const game = session?.game ?? null;
  const tribute = session?.tribute ?? null;

  const onPlay = useCallback((cards: ReadonlyArray<Card>) => {
    setState((s) => {
      if (s.session === null) {
        return s;
      }

      const seat = s.session.humanSeat;

      if (seat === null) {
        return s;
      }

      if (s.session.tribute !== null) {
        return s;
      }

      if (gameIsOver(s.session.game)) {
        return s;
      }

      if (s.session.game.turn !== seat) {
        return s;
      }

      const hand = classifyHand(cards);

      if (hand === null) {
        return s;
      }

      const next = applyPlay(s.session.game, seat, { kind: "play", hand });

      if (next === s.session.game) {
        return s;
      }

      return { ...s, session: { ...s.session, game: next } };
    });
  }, []);

  const onPass = useCallback(() => {
    setState((s) => {
      if (s.session === null) {
        return s;
      }

      const seat = s.session.humanSeat;

      if (seat === null) {
        return s;
      }

      if (s.session.tribute !== null) {
        return s;
      }

      if (gameIsOver(s.session.game)) {
        return s;
      }

      if (s.session.game.turn !== seat) {
        return s;
      }

      const next = applyPlay(s.session.game, seat, { kind: "pass" });

      if (next === s.session.game) {
        return s;
      }

      return {
        ...s,
        lastPassEvent: nextPassEvent(s.lastPassEvent, seat),
        session: { ...s.session, game: next },
      };
    });
  }, []);

  const onAsk = useCallback((card: Card) => {
    setState((s) => {
      if (s.session === null) {
        return s;
      }

      const t = s.session.tribute;

      if (t === null) {
        return s;
      }

      const seat = s.session.humanSeat;

      if (seat === null) {
        return s;
      }

      const active = currentRoleAndTribute(t);

      if (active === null) {
        return s;
      }

      if (active.tribute.phase !== "ask") {
        return s;
      }

      if (active.tribute.asker !== seat) {
        return s;
      }

      const targetHand = effectiveTargetHand(t.fresh, active.tribute);
      const { state: next } = askCard(active.tribute, card, targetHand);

      if (next === active.tribute) {
        return s;
      }

      return {
        ...s,
        session: {
          ...s.session,
          tribute: withTributeUpdated(t, active.role, next),
        },
      };
    });
  }, []);

  const onReturn = useCallback((cards: ReadonlyArray<Card>) => {
    setState((s) => {
      if (s.session === null) {
        return s;
      }

      const t = s.session.tribute;

      if (t === null) {
        return s;
      }

      const seat = s.session.humanSeat;

      if (seat === null) {
        return s;
      }

      const active = currentRoleAndTribute(t);

      if (active === null) {
        return s;
      }

      if (active.tribute.phase !== "return") {
        return s;
      }

      if (active.tribute.asker !== seat) {
        return s;
      }

      const next = returnCards(active.tribute, cards);

      if (next === active.tribute) {
        return s;
      }

      return {
        ...s,
        session: {
          ...s.session,
          tribute: withTributeUpdated(t, active.role, next),
        },
      };
    });
  }, []);

  useEffect(() => {
    if (session === null) {
      return undefined;
    }

    const seat = session.humanSeat;
    const currentTribute = session.tribute;
    const currentGame = session.game;

    if (currentTribute === null && !gameIsOver(currentGame) && currentGame.turn !== seat) {
      const botSeat = currentGame.turn;
      const strategy = session.strategies[botSeat];

      if (strategy === null) {
        return undefined;
      }

      const action = decide({ phase: "play", strategy, state: currentGame, seat: botSeat });

      if (action.kind !== "play" && action.kind !== "pass") {
        return undefined;
      }

      const playAction = action;
      const delay = playAction.kind === "pass" ? BOT_PASS_MS : BOT_PLAY_MS;

      const id = setTimeout(() => {
        setState((s) => {
          if (s.session === null) {
            return s;
          }

          if (s.session.tribute !== null) {
            return s;
          }

          if (gameIsOver(s.session.game)) {
            return s;
          }

          if (s.session.game.turn !== botSeat) {
            return s;
          }

          const next = applyPlay(s.session.game, botSeat, playAction);

          if (next === s.session.game) {
            return s;
          }

          const passEvent =
            playAction.kind === "pass" ? nextPassEvent(s.lastPassEvent, botSeat) : s.lastPassEvent;

          return { ...s, lastPassEvent: passEvent, session: { ...s.session, game: next } };
        });
      }, delay);

      return () => clearTimeout(id);
    }

    if (currentTribute === null && gameIsOver(currentGame)) {
      const freshSeed = randomSeed();

      const id = setTimeout(() => {
        setState((s) => {
          if (s.session === null) {
            return s;
          }

          if (s.session.tribute !== null) {
            return s;
          }

          if (!gameIsOver(s.session.game)) {
            return s;
          }

          const titles = finalTitles(s.session.game);

          if (titles === null) {
            return s;
          }

          const humanSeatForScoring = s.session.humanSeat;

          const { lifetime: nextLifetime, sessionRoleCounts: nextCounts } =
            humanSeatForScoring === null
              ? { lifetime: s.lifetime, sessionRoleCounts: s.session.sessionRoleCounts }
              : scoreGameOver(s.lifetime, s.session.sessionRoleCounts, humanSeatForScoring, titles);

          return {
            ...s,
            lifetime: nextLifetime,
            session: {
              ...s.session,
              titlesFromLastGame: titles,
              sessionRoleCounts: nextCounts,
              tribute: {
                king: startKingTribute(s.session.game),
                queen: startQueenTribute(s.session.game),
                freshSeed,
                fresh: freshDealFor(s.session.game, freshSeed),
              },
            },
          };
        });
      }, BETWEEN_GAMES_MS);

      return () => clearTimeout(id);
    }

    if (currentTribute !== null) {
      const active = currentRoleAndTribute(currentTribute);

      if (active === null) {
        const id = setTimeout(() => {
          setState((s) => {
            if (s.session === null) {
              return s;
            }

            const t = s.session.tribute;

            if (t === null) {
              return s;
            }

            if (currentRoleAndTribute(t) !== null) {
              return s;
            }

            const next = finalizeTribute(s.session.game, t.king, t.queen, t.freshSeed);

            return {
              ...s,
              session: {
                ...s.session,
                seed: t.freshSeed,
                game: next,
                tribute: null,
                gameCount: s.session.gameCount + 1,
              },
            };
          });
        }, 0);

        return () => clearTimeout(id);
      }

      const { role, tribute: current } = active;

      if (seat !== null && current.asker === seat) {
        return undefined;
      }

      if (current.phase === "ask") {
        const askerHand = effectiveAskerHand(currentTribute.fresh, current);
        const strategy = session.strategies[current.asker];

        if (strategy === null) {
          return undefined;
        }

        const action = decide({ phase: "tribute-ask", strategy, state: current, askerHand });

        if (action.kind !== "ask") {
          return undefined;
        }

        const id = setTimeout(() => {
          setState((s) => {
            if (s.session === null) {
              return s;
            }

            const t = s.session.tribute;

            if (t === null) {
              return s;
            }

            const a = currentRoleAndTribute(t);

            if (a === null || a.role !== role) {
              return s;
            }

            const targetHand = effectiveTargetHand(t.fresh, a.tribute);
            const { state: next } = askCard(a.tribute, action.card, targetHand);

            if (next === a.tribute) {
              return s;
            }

            return {
              ...s,
              session: { ...s.session, tribute: withTributeUpdated(t, role, next) },
            };
          });
        }, BOT_ASK_MS);

        return () => clearTimeout(id);
      }

      if (current.returnsRemaining === 0) {
        return undefined;
      }

      const giverHand = effectiveAskerHand(currentTribute.fresh, current);
      const strategy = session.strategies[current.asker];

      if (strategy === null) {
        return undefined;
      }

      const action = decide({ phase: "tribute-return", strategy, state: current, giverHand });

      if (action.kind !== "return") {
        return undefined;
      }

      const delay = BOT_RETURN_MS * Math.max(action.cards.length, 1);

      const id = setTimeout(() => {
        setState((s) => {
          if (s.session === null) {
            return s;
          }

          const t = s.session.tribute;

          if (t === null) {
            return s;
          }

          const a = currentRoleAndTribute(t);

          if (a === null || a.role !== role) {
            return s;
          }

          const next = returnCards(a.tribute, action.cards);

          if (next === a.tribute) {
            return s;
          }

          return {
            ...s,
            session: { ...s.session, tribute: withTributeUpdated(t, role, next) },
          };
        });
      }, delay);

      return () => clearTimeout(id);
    }

    return undefined;
  }, [session]);

  const restart = useCallback(() => {
    const seed = randomSeed();
    const freshSession = mode === "watch" ? newWatchSession() : newPlaySession();

    setState((s) => {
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
    });
  }, [mode]);

  const startSession = useCallback(
    (tier: StrategyName = "easy") => {
      const freshSession = mode === "watch" ? newWatchSession() : newPlaySession(tier);

      setState((s) => ({ ...s, session: freshSession, lastPassEvent: null, sessionSummary: null }));
    },
    [mode],
  );

  const onEndSession = useCallback(() => {
    setState((s) => {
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
    });
  }, []);

  const dismissSessionSummary = useCallback(() => {
    setState((s) => (s.sessionSummary === null ? s : { ...s, sessionSummary: null }));
  }, []);

  const finishedTitles = useMemo(() => (game === null ? null : finalTitles(game)), [game]);

  const tributeView = useMemo<TributeView | null>(() => {
    if (tribute === null) {
      return null;
    }

    const active = currentRoleAndTribute(tribute);

    if (active === null) {
      return null;
    }

    return {
      king: tribute.king,
      queen: tribute.queen,
      current: active.tribute,
      role: active.role,
      askerHand: effectiveAskerHand(tribute.fresh, active.tribute),
      targetHand: effectiveTargetHand(tribute.fresh, active.tribute),
    };
  }, [tribute]);

  const activeSession = useMemo<ActiveSession | null>(() => {
    if (session === null) {
      return null;
    }

    return {
      humanSeat: session.humanSeat,
      gameCount: session.gameCount,
      sessionRoleCounts: session.sessionRoleCounts,
    };
  }, [session]);

  return {
    session: activeSession,
    game,
    finishedTitles,
    humanSeat,
    lifetime: lifetime ?? emptyLifetime(),
    lastPassEvent,
    tribute: tributeView,
    sessionSummary,
    onPlay,
    onPass,
    onAsk,
    onReturn,
    onEndSession,
    dismissSessionSummary,
    startSession,
    restart,
  };
}
