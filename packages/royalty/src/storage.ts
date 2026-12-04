import { type } from "arktype";
import type { Type } from "arktype";

import { perStorage } from "@projects/local-store/browser-storage";
import type { StorageApi } from "@projects/local-store/browser-storage";
import { migrateLegacyKey } from "@projects/local-store/legacy-key";
import { createRowCollection, remove, upsert } from "@projects/local-store/row-collection";
import type { RowCollection } from "@projects/local-store/row-collection";

import type { GameState, Seat, Title, TributeState } from "./engine";
import { legacyStorage } from "./legacy-storage";
import { deserializeSession, serializeSession, sessionSchema } from "./session-codec";
import type { SerializedSession } from "./session-codec";
import type { StrategyName } from "./strategy";

const LIFETIME_STORAGE_KEY = "royalty:lifetime";
export const SESSION_STORAGE_KEY = "royalty:session";

// The single blob written before the collections: read once on load, moved in, removed.
export const STORAGE_KEY = "royalty:v1";

const SCHEMA_VERSION = 1;

const LIFETIME_ROW = "lifetime";

const SESSION_ROW = "current";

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

type LifetimeRow = LifetimeBlob & { id: typeof LIFETIME_ROW };

type SessionRow = { id: typeof SESSION_ROW; session: SerializedSession };

const count = "number.integer >= 0";

const lifetimeRowSchema: Type<LifetimeRow> = type({
  id: `'${LIFETIME_ROW}'`,
  gamesPlayed: count,
  kings: count,
  queens: count,
  thirds: count,
  jokers: count,
  longestKingStreak: count,
  longestJokerStreak: count,
  currentKingStreak: count,
  currentJokerStreak: count,
});

const sessionRowSchema: Type<SessionRow> = type({
  id: `'${SESSION_ROW}'`,
  session: sessionSchema,
});

export type RoyaltyStore = {
  // Lifetime stats, as the single `lifetime` row.
  lifetime: RowCollection<LifetimeRow, typeof LIFETIME_ROW>;
  // The Session in progress, as the single `current` row (none between Sessions).
  session: RowCollection<SessionRow, typeof SESSION_ROW>;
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

export function createRoyaltyStore(storage: StorageApi): RoyaltyStore {
  const store: RoyaltyStore = {
    lifetime: createRowCollection<LifetimeRow, typeof LIFETIME_ROW>({
      storageKey: LIFETIME_STORAGE_KEY,
      storage,
      schema: lifetimeRowSchema,
    }),
    session: createRowCollection<SessionRow, typeof SESSION_ROW>({
      storageKey: SESSION_STORAGE_KEY,
      storage,
      schema: sessionRowSchema,
    }),
  };

  migrateLegacyKey(storage, STORAGE_KEY, (raw) => {
    const legacy = legacyStorage(raw);

    if (legacy === null) {
      return;
    }

    upsert(store.lifetime, { id: LIFETIME_ROW, ...legacy.lifetime });

    if (legacy.session !== null) {
      upsert(store.session, { id: SESSION_ROW, session: legacy.session });
    }
  });

  return store;
}

const defaultStore = perStorage(createRoyaltyStore);

export function load(): RoyaltyStorage {
  const store = defaultStore();
  const lifetime = store.lifetime.get(LIFETIME_ROW);
  const session = store.session.get(SESSION_ROW);

  return {
    schemaVersion: SCHEMA_VERSION,
    currentSession: session === undefined ? null : deserializeSession(session.session),
    lifetime: lifetime === undefined ? emptyLifetime() : lifetimeOf(lifetime),
  };
}

export function save(state: RoyaltyStorage): void {
  const store = defaultStore();

  upsert(store.lifetime, { id: LIFETIME_ROW, ...state.lifetime });

  if (state.currentSession === null) {
    remove(store.session, SESSION_ROW);
  } else {
    upsert(store.session, { id: SESSION_ROW, session: serializeSession(state.currentSession) });
  }
}

// Field by field, so the row's id and TanStack DB's `$` virtual props stay behind.
function lifetimeOf(row: LifetimeRow): LifetimeBlob {
  return {
    gamesPlayed: row.gamesPlayed,
    kings: row.kings,
    queens: row.queens,
    thirds: row.thirds,
    jokers: row.jokers,
    longestKingStreak: row.longestKingStreak,
    longestJokerStreak: row.longestJokerStreak,
    currentKingStreak: row.currentKingStreak,
    currentJokerStreak: row.currentJokerStreak,
  };
}
