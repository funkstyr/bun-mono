import { type } from "arktype";
import { describe, expect, it } from "vitest";

import { applyPlay, classifyHand, finalTitles } from "./engine";
import type { GameState } from "./engine";
import {
  archivePath,
  archivedDeal,
  buildGameArchive,
  gameArchive,
  GAME_ARCHIVE_VERSION,
} from "./game-archive";
import type { GameArchive } from "./game-archive";
import { RoyaltyTable } from "./room-kind/_table-harness";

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

// Game 1 played out, its tribute, then Game 2 played out: Game 2's archive.
function afterTributeArchive(): GameArchive {
  const table = new RoyaltyTable();

  table.claim("u1");
  table.deal(99);
  table.playOut();
  table.dealAndTribute(100);
  table.playOut();

  const log = table.state.playLog.game;
  const titles = table.state.game === null ? null : finalTitles(table.state.game);

  if (log === null || titles === null || log.gameNumber !== 2) {
    throw new Error("game 2 did not finish");
  }

  return buildGameArchive(log, titles, table.now);
}

function replay(archive: GameArchive): GameState {
  let game = archivedDeal(archive);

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

  it("replaying a Game dealt after a tribute reproduces its titles, cards exchanged", () => {
    const archive = afterTributeArchive();

    expect(archive).toMatchObject({ version: GAME_ARCHIVE_VERSION, gameNumber: 2 });
    expect(archive.tribute?.king.received.length).toBeGreaterThan(0);
    expect(gameArchive(archive)).not.toBeInstanceOf(type.errors);
    expect(finalTitles(replay(archive))).toEqual(archive.titles);
  });

  it("a Game 1 archive records no tribute", () => {
    expect(finishedArchive().tribute).toBeNull();
  });

  it("still reads a version 1 archive, from before Rooms had a tribute, as having none", () => {
    const { tribute: _tribute, ...current } = finishedArchive();
    const v1 = gameArchive({ ...current, version: 1 });

    if (v1 instanceof type.errors) {
      throw new Error(v1.summary);
    }

    expect(v1.version).toBe(1);
    expect(finalTitles(replay(v1))).toEqual(current.titles);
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
