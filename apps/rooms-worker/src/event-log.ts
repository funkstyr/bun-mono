import { EVENT_LOG_CAP, prunedPositions } from "@projects/room-server/room-step";

// One stored event as pruning reads it: its kind is null when the stored
// body doesn't read as JSON.
export type StoredEventKind = { position: number; kind: string | null };

// The positions to delete after a step, by room-server's per-kind rule (the
// Bun host's too). `primary` is the Room's own kind, which `room.*` events
// count against. No kind can pass the cap until the whole log does, so the
// kinds are only read (`readLog`) once `total` is past it. Events whose kind
// can't be read are capped together, apart from every kind.
export function eventsToPrune(
  total: number,
  readLog: () => ReadonlyArray<StoredEventKind>,
  primary: string,
): Array<number> {
  if (total <= EVENT_LOG_CAP) {
    return [];
  }

  const log = readLog().map((row) => ({ position: row.position, kind: row.kind ?? "" }));

  return prunedPositions(log, primary);
}
