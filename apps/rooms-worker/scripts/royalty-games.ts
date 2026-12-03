import { type } from "arktype";
// `bun analytics:royalty-games --dir <folder> --from YYYY-MM-DD [--to YYYY-MM-DD]`:
// summarizes finished Royalty Game archives (every move, bots included) by
// who played. The folder uses the archive layout `YYYY/MM/DD/<slug>-<game>.json`:
// the Bun server's ROYALTY_ARCHIVE_DIR, or the R2 bucket synced down with the
// S3-compatible API (see apps/rooms-worker/CLAUDE.md).
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { gameArchive } from "@projects/room-server/royalty-archive";
import type { GameArchive } from "@projects/room-server/royalty-archive";

import { archiveDays } from "./archive-days";
import { summarizeArchives } from "./archive-summary";

const today = new Date().toISOString().slice(0, 10);

const { values } = parseArgs({
  options: {
    // Where `bun --filter` runs this (apps/rooms-worker), the Bun server's default archive folder.
    dir: { type: "string", default: "../server/.data/royalty-games" },
    from: { type: "string", default: today },
    to: { type: "string", default: today },
  },
});

const days = archiveDays(values.from, values.to);

if (days.length === 0) {
  console.error("--from and --to must be YYYY-MM-DD, with --from on or before --to.");
  process.exit(1);
}

const archives: Array<GameArchive> = [];
let invalid = 0;

for (const day of days) {
  // eslint-disable-next-line no-await-in-loop -- one day's folder at a time
  for (const file of await filesIn(join(values.dir, day))) {
    // eslint-disable-next-line no-await-in-loop -- archives are small; order doesn't matter
    const parsed = gameArchive(JSON.parse(await readFile(file, "utf8")));

    if (parsed instanceof type.errors) {
      invalid += 1;
    } else {
      archives.push(parsed);
    }
  }
}

const summary = summarizeArchives(archives);

console.log(`${summary.games} Games from ${values.from} to ${values.to} in ${values.dir}`);

if (invalid > 0) {
  console.warn(`${invalid} file(s) were not valid v1 archives and were skipped.`);
}

console.log(
  `median ${summary.medianMoves} moves, ${Math.round(summary.medianDurationMs / 1000)}s per Game`,
);

console.table(
  Object.fromEntries(
    Object.entries(summary.byOccupant).map(([who, s]) => [
      who,
      { moves: s.moves, passRate: s.passRate.toFixed(2), ...s.titles },
    ]),
  ),
);

console.table(
  Object.fromEntries(Object.entries(summary.byOccupant).map(([who, s]) => [who, s.handTypes])),
);

async function filesIn(dir: string): Promise<Array<string>> {
  try {
    const names = await readdir(dir);

    return names.filter((name) => name.endsWith(".json")).map((name) => join(dir, name));
  } catch {
    return [];
  }
}
