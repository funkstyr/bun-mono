import { decide } from "./bot";
import {
  applyPlay,
  askCard,
  WATCH_BETWEEN_GAMES_MS,
  BOT_ASK_MS,
  BOT_PASS_MS,
  BOT_PLAY_MS,
  BOT_RETURN_MS,
  finalizeTribute,
  finalTitles,
  freshDealFor,
  gameIsOver,
  returnCards,
  startKingTribute,
  startQueenTribute,
} from "./engine";
import type { Card, TributeState } from "./engine";
import { scoreGameOver } from "./scoring";
import type { SessionBlob } from "./storage";
import {
  currentRoleAndTribute,
  effectiveAskerHand,
  effectiveTargetHand,
  withTributeUpdated,
} from "./tribute/tribute-bundle";
import type { TributeBundle } from "./tribute/tribute-bundle";
import { nextPassEvent } from "./use-game-helpers";
import type { HookState } from "./use-game-helpers";

// The next thing the table does on its own (a bot's move, scoring a finished Game,
// closing a finished tribute), and how long it waits first. `advance` re-checks
// the state it lands on and leaves it alone if the moment has passed.
export type BotStep = {
  delay: number;
  advance: (s: HookState, freshSeed: number) => HookState;
};

type Role = "king" | "queen";

export function nextBotStep(session: SessionBlob): BotStep | null {
  if (session.tribute !== null) {
    return nextTributeStep(session, session.tribute);
  }

  // A Player reads the results until they press Next game; Watch moves on by itself.
  if (gameIsOver(session.game)) {
    return session.humanSeat === null
      ? { delay: WATCH_BETWEEN_GAMES_MS, advance: scoreAndStartTribute }
      : null;
  }

  if (session.game.turn === session.humanSeat) {
    return null;
  }

  return botPlayStep(session);
}

function botPlayStep(session: SessionBlob): BotStep | null {
  const botSeat = session.game.turn;
  const strategy = session.strategies[botSeat];

  if (strategy === null) {
    return null;
  }

  const action = decide({ phase: "play", strategy, state: session.game, seat: botSeat });

  if (action.kind !== "play" && action.kind !== "pass") {
    return null;
  }

  const advance = (s: HookState): HookState => {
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

    const next = applyPlay(s.session.game, botSeat, action);

    if (next === s.session.game) {
      return s;
    }

    const passEvent =
      action.kind === "pass" ? nextPassEvent(s.lastPassEvent, botSeat) : s.lastPassEvent;

    return { ...s, lastPassEvent: passEvent, session: { ...s.session, game: next } };
  };

  return { delay: action.kind === "pass" ? BOT_PASS_MS : BOT_PLAY_MS, advance };
}

// Scores a finished Game and opens the next one's Tribute: Watch's pause runs it, and so
// does a Player's Next game.
export function scoreAndStartTribute(s: HookState, freshSeed: number): HookState {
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

  const humanSeat = s.session.humanSeat;

  const { lifetime, sessionRoleCounts } =
    humanSeat === null
      ? { lifetime: s.lifetime, sessionRoleCounts: s.session.sessionRoleCounts }
      : scoreGameOver(s.lifetime, s.session.sessionRoleCounts, humanSeat, titles);

  return {
    ...s,
    lifetime,
    session: {
      ...s.session,
      titlesFromLastGame: titles,
      sessionRoleCounts,
      tribute: {
        king: startKingTribute(s.session.game),
        queen: startQueenTribute(s.session.game),
        freshSeed,
        fresh: freshDealFor(s.session.game, freshSeed),
      },
    },
  };
}

function closeTribute(s: HookState): HookState {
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

  return {
    ...s,
    session: {
      ...s.session,
      seed: t.freshSeed,
      game: finalizeTribute(s.session.game, t.king, t.queen, t.freshSeed),
      tribute: null,
      gameCount: s.session.gameCount + 1,
    },
  };
}

function nextTributeStep(session: SessionBlob, bundle: TributeBundle): BotStep | null {
  const active = currentRoleAndTribute(bundle);

  if (active === null) {
    return { delay: 0, advance: closeTribute };
  }

  const { role, tribute: current } = active;

  if (session.humanSeat !== null && current.asker === session.humanSeat) {
    return null;
  }

  const strategy = session.strategies[current.asker];

  if (current.phase === "ask") {
    if (strategy === null) {
      return null;
    }

    const askerHand = effectiveAskerHand(bundle.fresh, current);
    const action = decide({ phase: "tribute-ask", strategy, state: current, askerHand });

    if (action.kind !== "ask") {
      return null;
    }

    return { delay: BOT_ASK_MS, advance: tributeMove(role, (t, b) => botAsk(t, b, action.card)) };
  }

  if (current.returnsRemaining === 0 || strategy === null) {
    return null;
  }

  const giverHand = effectiveAskerHand(bundle.fresh, current);
  const action = decide({ phase: "tribute-return", strategy, state: current, giverHand });

  if (action.kind !== "return") {
    return null;
  }

  return {
    delay: BOT_RETURN_MS * Math.max(action.cards.length, 1),
    advance: tributeMove(role, (t) => returnCards(t, action.cards)),
  };
}

function botAsk(tribute: TributeState, bundle: TributeBundle, card: Card): TributeState {
  return askCard(tribute, card, effectiveTargetHand(bundle.fresh, tribute)).state;
}

// Applies a bot's tribute move if `role`'s tribute is still the one in progress.
function tributeMove(
  role: Role,
  move: (tribute: TributeState, bundle: TributeBundle) => TributeState,
): (s: HookState) => HookState {
  return (s) => {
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

    const next = move(a.tribute, t);

    if (next === a.tribute) {
      return s;
    }

    return { ...s, session: { ...s.session, tribute: withTributeUpdated(t, role, next) } };
  };
}
