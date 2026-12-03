import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import type { SignalSink } from "@projects/room-server/room-actor";
import { archivePath } from "@projects/room-server/royalty-archive";
import { isRoyaltySignal } from "@projects/room-server/royalty-signals";

type Write = (path: string, body: string) => Promise<void>;

async function writeCreatingDirs(path: string, body: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, body);
}

async function writeLogged(write: Write, path: string, body: string): Promise<void> {
  try {
    await write(path, body);
  } catch (error) {
    console.error("archive_write_failed", { path, error });
  }
}

// Writes each finished Royalty Game's archive to `<dir>/<archivePath>`
// (`YYYY/MM/DD/<slug>-<game>.json`, the UTC date it ended), the same layout
// the rooms-worker uses under its R2 prefix. A failed write is logged and
// dropped: archiving never affects play.
export function royaltyArchiveSink(dir: string, write: Write = writeCreatingDirs): SignalSink {
  return (signal, room) => {
    if (!isRoyaltySignal(signal) || signal.kind !== "royalty.game_archived") {
      return;
    }

    const { archive } = signal;
    const path = join(dir, archivePath(room.slug, archive));

    void writeLogged(write, path, JSON.stringify({ slug: room.slug, ...archive }));
  };
}
