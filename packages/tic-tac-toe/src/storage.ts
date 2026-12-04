import { type } from "arktype";
import type { Type } from "arktype";

import { perStorage } from "@projects/local-store/browser-storage";
import type { StorageApi } from "@projects/local-store/browser-storage";
import { migrateLegacyKey } from "@projects/local-store/legacy-key";
import { createRowCollection, upsert } from "@projects/local-store/row-collection";
import type { RowCollection } from "@projects/local-store/row-collection";

import type { Difficulty, Side } from "./engine";
import { legacySide, legacyStats } from "./legacy-storage";

export const SCORES_STORAGE_KEY = "tic-tac-toe:scores";
const SETTINGS_STORAGE_KEY = "tic-tac-toe:settings";

// Keys written before the collections: read once on load, moved in, removed.
export const SIDE_STORAGE_KEY = "tic-tac-toe:side";
export const STATS_STORAGE_KEY = "tic-tac-toe:stats";

const SIDE_ROW = "side";

const DIFFICULTIES: ReadonlyArray<Difficulty> = ["easy", "medium", "hard"];

export type Score = { wins: number; losses: number; draws: number };

export type StatsBlob = Record<Difficulty, Score>;

const count = "number.integer >= 0";

type ScoreRow = Score & { id: Difficulty };

type SideRow = { id: typeof SIDE_ROW; side: Side };

const scoreRowSchema: Type<ScoreRow> = type({
  id: "'easy' | 'medium' | 'hard'",
  wins: count,
  losses: count,
  draws: count,
});

const sideRowSchema: Type<SideRow> = type({ id: `'${SIDE_ROW}'`, side: "'X' | 'O'" });

export type TicTacToeStore = {
  // One row per Difficulty.
  scores: RowCollection<ScoreRow, Difficulty>;
  // The side last played, as the single `side` row.
  settings: RowCollection<SideRow, typeof SIDE_ROW>;
};

export function createTicTacToeStore(storage: StorageApi): TicTacToeStore {
  const store: TicTacToeStore = {
    scores: createRowCollection<ScoreRow, Difficulty>({
      storageKey: SCORES_STORAGE_KEY,
      storage,
      schema: scoreRowSchema,
    }),
    settings: createRowCollection<SideRow, typeof SIDE_ROW>({
      storageKey: SETTINGS_STORAGE_KEY,
      storage,
      schema: sideRowSchema,
    }),
  };

  migrateLegacyKey(storage, STATS_STORAGE_KEY, (raw) => {
    for (const [id, score] of legacyStats(raw)) {
      upsert(store.scores, { id, ...score });
    }
  });

  migrateLegacyKey(storage, SIDE_STORAGE_KEY, (raw) => {
    upsert(store.settings, { id: SIDE_ROW, side: legacySide(raw) });
  });

  return store;
}

const defaultStore = perStorage(createTicTacToeStore);

function emptyScore(): Score {
  return { wins: 0, losses: 0, draws: 0 };
}

function scoreOf(store: TicTacToeStore, difficulty: Difficulty): Score {
  const row = store.scores.get(difficulty);

  return row === undefined
    ? emptyScore()
    : { wins: row.wins, losses: row.losses, draws: row.draws };
}

export function readStats(): StatsBlob {
  const store = defaultStore();

  return {
    easy: scoreOf(store, "easy"),
    medium: scoreOf(store, "medium"),
    hard: scoreOf(store, "hard"),
  };
}

export function writeStats(stats: StatsBlob): void {
  const store = defaultStore();

  for (const id of DIFFICULTIES) {
    upsert(store.scores, { id, ...stats[id] });
  }
}

export function readLastUsedSide(): Side {
  return defaultStore().settings.get(SIDE_ROW)?.side ?? "X";
}

export function persistSide(side: Side): void {
  upsert(defaultStore().settings, { id: SIDE_ROW, side });
}
