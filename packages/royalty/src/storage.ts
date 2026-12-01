import { ALL_SEATS } from "./engine";
import type { GameState, Seat, Title, TrickState, TributeState } from "./engine";
import type { StrategyName } from "./strategy";

export const STORAGE_KEY = "royalty:v1";
export const SCHEMA_VERSION = 1;

export type RoleCounts = { king: number; queen: number; third: number; joker: number };

export type LifetimeBlob = {
  gamesPlayed: number;
  kings: number;
  queens: number;
  thirds: number;
  jokers: number;
  longestKingStreak: number;
  longestJokerStreak: number;
  currentKingStreak: number;
  currentJokerStreak: number;
};

export type SessionSummary = {
  gamesPlayed: number;
  roleCounts: RoleCounts;
};

export type TributeBundleBlob = {
  king: TributeState;
  queen: TributeState;
  fresh: GameState;
  freshSeed: number;
};

export type SessionBlob = {
  humanSeat: Seat | null;
  seed: number;
  game: GameState;
  tribute: TributeBundleBlob | null;
  titlesFromLastGame: Record<Seat, Title> | null;
  gameCount: number;
  sessionRoleCounts: RoleCounts;
  strategies: Record<Seat, StrategyName | null>;
};

export type RoyaltyStorage = {
  schemaVersion: typeof SCHEMA_VERSION;
  currentSession: SessionBlob | null;
  lifetime: LifetimeBlob;
};

export function emptyLifetime(): LifetimeBlob {
  return {
    gamesPlayed: 0,
    kings: 0,
    queens: 0,
    thirds: 0,
    jokers: 0,
    longestKingStreak: 0,
    longestJokerStreak: 0,
    currentKingStreak: 0,
    currentJokerStreak: 0,
  };
}

export function emptyRoleCounts(): RoleCounts {
  return { king: 0, queen: 0, third: 0, joker: 0 };
}

export function emptyStorage(): RoyaltyStorage {
  return {
    schemaVersion: SCHEMA_VERSION,
    currentSession: null,
    lifetime: emptyLifetime(),
  };
}

type SerializedTrick = Omit<TrickState, "passedThisTrick"> & { passedThisTrick: Array<Seat> };

type SerializedGame = Omit<GameState, "trick"> & { trick: SerializedTrick };

type SerializedTribute = Omit<TributeBundleBlob, "fresh"> & { fresh: SerializedGame };

type SerializedSession = Omit<SessionBlob, "game" | "tribute"> & {
  game: SerializedGame;
  tribute: SerializedTribute | null;
};

type SerializedStorage = Omit<RoyaltyStorage, "currentSession"> & {
  currentSession: SerializedSession | null;
};

function serializeGame(game: GameState): SerializedGame {
  return {
    ...game,
    trick: {
      top: game.trick.top,
      lastPlayer: game.trick.lastPlayer,
      passedThisTrick: Array.from(game.trick.passedThisTrick),
    },
  };
}

function deserializeGame(game: SerializedGame): GameState {
  return {
    ...game,
    trick: {
      top: game.trick.top,
      lastPlayer: game.trick.lastPlayer,
      passedThisTrick: new Set(game.trick.passedThisTrick),
    },
  };
}

function serializeSession(session: SessionBlob): SerializedSession {
  return {
    ...session,
    game: serializeGame(session.game),
    tribute:
      session.tribute === null
        ? null
        : {
            ...session.tribute,
            fresh: serializeGame(session.tribute.fresh),
          },
  };
}

function deserializeSession(session: SerializedSession): SessionBlob {
  return {
    ...session,
    game: deserializeGame(session.game),
    tribute:
      session.tribute === null
        ? null
        : {
            ...session.tribute,
            fresh: deserializeGame(session.tribute.fresh),
          },
  };
}

export function load(): RoyaltyStorage {
  if (typeof window === "undefined") {
    return emptyStorage();
  }

  let raw: string | null;

  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return emptyStorage();
  }

  if (raw === null) {
    return emptyStorage();
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptyStorage();
  }

  if (!isJsonObject(parsed)) {
    return emptyStorage();
  }

  const envelope: ReadonlyMap<string, unknown> = new Map(Object.entries(parsed));

  if (envelope.get("schemaVersion") !== SCHEMA_VERSION) {
    return emptyStorage();
  }

  // SAFETY: the blob carries this build's SCHEMA_VERSION tag, and only `save` writes that tag,
  // always with a SerializedStorage payload. The one field older v1 writes may lack
  // (`strategies`) is re-checked by hasValidStrategies before the session is used.
  const stored = parsed as SerializedStorage;

  const session =
    stored.currentSession === null || stored.currentSession === undefined
      ? null
      : hasValidStrategies(stored.currentSession)
        ? deserializeSession(stored.currentSession)
        : null;

  return {
    schemaVersion: SCHEMA_VERSION,
    currentSession: session,
    lifetime: { ...emptyLifetime(), ...stored.lifetime },
  };
}

function hasValidStrategies(session: SerializedSession): boolean {
  const strategies: unknown = session.strategies;

  if (!isJsonObject(strategies)) {
    return false;
  }

  const fields: ReadonlyMap<string, unknown> = new Map(Object.entries(strategies));

  return ALL_SEATS.every((seat) => {
    const value = fields.get(String(seat));

    return value === null || value === "easy" || value === "hard";
  });
}

export function save(state: RoyaltyStorage): void {
  if (typeof window === "undefined") {
    return;
  }

  const serialized: SerializedStorage = {
    schemaVersion: SCHEMA_VERSION,
    currentSession: state.currentSession === null ? null : serializeSession(state.currentSession),
    lifetime: state.lifetime,
  };

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serialized));
  } catch {
    // best-effort persistence
  }
}

function isJsonObject(value: unknown): value is object {
  return value instanceof Object && !Array.isArray(value);
}
