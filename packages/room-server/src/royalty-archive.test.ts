import { type } from "arktype";
import { describe, expect, it } from "vitest";

import { applyPlay, classifyHand, dealGame, finalTitles } from "@projects/royalty/engine";
import type { GameState } from "@projects/royalty/engine";

import { RoyaltyTable } from "./_royalty-test-utils";
import {
  archivePath,
  buildGameArchive,
  gameArchive,
  GAME_ARCHIVE_VERSION,
} from "./royalty-archive";
import type { GameArchive } from "./royalty-archive";

function finishedArchive(leave = false): GameArchive {
  const table = new RoyaltyTable();

  table.claim("u1");
  table.deal(99);
  table.step();
  table.step();

  if (leave) {
    table.release("u1");
  }

  table.playOut();

  const log = table.state.playLog.game;
  const titles = table.state.game === null ? null : finalTitles(table.state.game);

  if (log === null || titles === null) {
    throw new Error("game did not finish");
  }

  return buildGameArchive(log, titles, table.now);
}

function replay(archive: GameArchive): GameState {
  let game = dealGame(archive.seed, archive.opener);

  for (const move of archive.moves) {
    const hand = classifyHand(move.cards);

    const action =
      move.action === "pass" || hand === null
        ? { kind: "pass" as const }
        : { kind: "play" as const, hand };

    game = applyPlay(game, move.seat, action);
  }

  return game;
}

describe("buildGameArchive", () => {
  it("replaying an archive reproduces its titles", () => {
    const archive = finishedArchive();

    expect(archive.version).toBe(GAME_ARCHIVE_VERSION);
    expect(finalTitles(replay(archive))).toEqual(archive.titles);
  });

  it("includes bot moves and mid-Game vacates", () => {
    const archive = finishedArchive(true);

    expect(archive.moves.some((move) => move.by === "bot")).toBe(true);
    expect(archive.vacates).toEqual([expect.objectContaining({ seat: 0, playerId: "u1" })]);
    expect(archive.seating[0]).toEqual({ kind: "human", playerId: "u1" });
  });

  it("validates a built archive and rejects one without a seed", () => {
    const archive = finishedArchive();
    const { seed: _seed, ...seedless } = archive;

    expect(gameArchive(archive)).not.toBeInstanceOf(type.errors);
    expect(gameArchive(seedless)).toBeInstanceOf(type.errors);
  });
});

describe("archivePath", () => {
  it("files a Game under the UTC day it ended, named by Room slug and Game number", () => {
    const archive = { ...finishedArchive(), gameNumber: 4, endedAt: Date.UTC(2026, 11, 3, 23, 59) };

    expect(archivePath("abc", archive)).toBe("2026/12/03/abc-4.json");
  });
});
