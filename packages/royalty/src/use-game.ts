import { useCallback, useEffect, useMemo, useState } from "react";

import { useDelayedAction } from "@projects/core-ui/use-delayed-action";

import { nextBotStep, scoreAndStartTribute } from "./bot-pacing";
import { applyPlay, classifyHand, finalTitles, gameIsOver } from "./engine";
import type { Card, GameState, Seat, Title, TributeState } from "./engine";
import type { LifetimeBlob, RoleCounts } from "./lifetime";
import { endSession, restartSession } from "./session-moves";
import { save } from "./storage";
import type { SessionSummary } from "./storage";
import type { StrategyName } from "./strategy";
import { humanAsk, humanReturn, tributeViewOf } from "./tribute/tribute-moves";
import {
  initialHookState,
  newPlaySession,
  newWatchSession,
  nextPassEvent,
  randomSeed,
} from "./use-game-helpers";
import type { HookState, PassEvent } from "./use-game-helpers";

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
  // Every Seat's cards for the next Game, as the tributes have moved them so far.
  hands: Record<Seat, ReadonlyArray<Card>>;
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
  // From a finished Game's results: score it and open the next Game's Tribute.
  nextGame: () => void;
};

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
    setState((s) => humanAsk(s, card));
  }, []);

  const onReturn = useCallback((cards: ReadonlyArray<Card>) => {
    setState((s) => humanReturn(s, cards));
  }, []);

  // Decided once per session state; any change (a move, a restart) re-arms the
  // pause, so a bot's move never lands on a table it wasn't decided for.
  const botStep = useMemo(() => (session === null ? null : nextBotStep(session)), [session]);

  const advanceBot = useCallback(() => {
    if (botStep === null) {
      return;
    }

    const freshSeed = randomSeed();

    setState((s) => botStep.advance(s, freshSeed));
  }, [botStep]);

  useDelayedAction(botStep?.delay ?? null, advanceBot);

  const restart = useCallback(() => {
    const seed = randomSeed();
    const freshSession = mode === "watch" ? newWatchSession() : newPlaySession();

    setState((s) => restartSession(s, mode, seed, freshSession));
  }, [mode]);

  const nextGame = useCallback(() => {
    const freshSeed = randomSeed();

    setState((s) => scoreAndStartTribute(s, freshSeed));
  }, []);

  const startSession = useCallback(
    (tier: StrategyName = "easy") => {
      const freshSession = mode === "watch" ? newWatchSession() : newPlaySession(tier);

      setState((s) => ({ ...s, session: freshSession, lastPassEvent: null, sessionSummary: null }));
    },
    [mode],
  );

  const onEndSession = useCallback(() => {
    setState(endSession);
  }, []);

  const dismissSessionSummary = useCallback(() => {
    setState((s) => (s.sessionSummary === null ? s : { ...s, sessionSummary: null }));
  }, []);

  const finishedTitles = useMemo(() => (game === null ? null : finalTitles(game)), [game]);

  const tributeView = useMemo(() => (tribute === null ? null : tributeViewOf(tribute)), [tribute]);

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
    lifetime,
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
    nextGame,
  };
}
