import { parseSnapshotJson, snapshotOf } from "./save-schema";
import type { SaveSnapshot } from "./save-schema";
import { readMeta, readSave, replaceSave } from "./save-store";
import type { SaveStore } from "./save-store";

export function toSnapshot(store: SaveStore): SaveSnapshot {
  return snapshotOf(readSave(store), readMeta(store));
}

// The I/O boundary: a snapshot arrives as JSON text and is validated whole.
// Nothing is written until a valid snapshot reaches `fromSnapshot`.
export function parseSnapshot(json: string): SaveSnapshot {
  return parseSnapshotJson(json);
}

// Makes the store hold exactly this snapshot's Save and metadata.
export function fromSnapshot(store: SaveStore, snapshot: SaveSnapshot): void {
  replaceSave(store, snapshot);
}
