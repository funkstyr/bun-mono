import { expect, it } from "vitest";

import {
  createTicTacToeStore,
  persistSide,
  readLastUsedSide,
  readStats,
  SIDE_STORAGE_KEY,
  STATS_STORAGE_KEY,
  writeStats,
} from "./storage";
import type { StatsBlob } from "./storage";

// What the game stored before its collections: a JSON blob of Scores and the
// bare side text.
const legacyStats: StatsBlob = {
  easy: { wins: 3, losses: 1, draws: 0 },
  medium: { wins: 0, losses: 2, draws: 5 },
  hard: { wins: 1, losses: 9, draws: 1 },
};

const zero = { wins: 0, losses: 0, draws: 0 };

it("moves legacy stats and side into the collections and removes the legacy keys", () => {
  window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(legacyStats));
  window.localStorage.setItem(SIDE_STORAGE_KEY, "O");

  expect(readStats()).toEqual(legacyStats);
  expect(readLastUsedSide()).toBe("O");
  expect(window.localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
  expect(window.localStorage.getItem(SIDE_STORAGE_KEY)).toBeNull();
});

it("migrated stats are still there on the next load", () => {
  window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(legacyStats));

  readStats();

  const reloaded = createTicTacToeStore(window.localStorage);

  expect(reloaded.scores.get("hard")).toMatchObject({ id: "hard", ...legacyStats.hard });
});

it("keeps the valid Difficulties of a partly corrupt legacy blob", () => {
  window.localStorage.setItem(
    STATS_STORAGE_KEY,
    JSON.stringify({ easy: { wins: 2, losses: 0, draws: 0 }, medium: { wins: -1 }, hard: null }),
  );

  expect(readStats()).toEqual({ easy: { wins: 2, losses: 0, draws: 0 }, medium: zero, hard: zero });
});

it("drops a legacy blob that isn't JSON", () => {
  window.localStorage.setItem(STATS_STORAGE_KEY, "{not json");

  expect(readStats()).toEqual({ easy: zero, medium: zero, hard: zero });
  expect(window.localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
});

it("writes and reads back stats and side", () => {
  writeStats({ ...legacyStats, easy: { wins: 10, losses: 0, draws: 0 } });

  persistSide("O");

  expect(readStats().easy).toEqual({ wins: 10, losses: 0, draws: 0 });
  expect(readLastUsedSide()).toBe("O");
});
