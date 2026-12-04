import { eventsToPrune } from "./event-log";
import type { StoredEventKind } from "./event-log";
import type { ListingState, Visibility } from "./room-session";
import type { PendingVacate } from "./room-timers";

export type Founding = {
  creatorId: string;
  kind: string;
  slug: string;
  visibility: Visibility;
};

// One durable event as the log stores it.
export type StoredEvent = { position: number; kind: string; body: string };

// SQLite rows this object has read and written since it woke: what the
// Workers Free plan meters (5M read, 100k written a day, account-wide).
export type SqlUsage = { rowsRead: number; rowsWritten: number };

type Row = Record<string, SqlStorageValue>;

// The SQLite tables behind one RoomObject. `meta` holds the founding facts
// (`creator`, `kind`, `slug`, `visibility`), what the Lobby was last told
// (`listing`, and a table's `listing_seats` / `listing_queued`) and the
// Listing's next refresh (`refresh_at`). `event` is the durable log;
// `vacate` lists Seats to free once their grace runs out. The log is capped
// per kind (`eventsToPrune`), the rule the Bun host runs, against an index
// of its positions and kinds kept in memory, so a step never rescans it.
export class RoomStore {
  private readonly storage: DurableObjectStorage;
  // Every stored event's position and kind, oldest first; null until read.
  private index: Array<StoredEventKind> | null = null;
  private readonly tally: SqlUsage = { rowsRead: 0, rowsWritten: 0 };

  constructor(storage: DurableObjectStorage) {
    this.storage = storage;
  }

  usage(): SqlUsage {
    return { ...this.tally };
  }

  migrate(): void {
    this.run(`
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS event (position INTEGER PRIMARY KEY, body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS vacate (user_id TEXT PRIMARY KEY, at INTEGER NOT NULL);
    `);

    // The driver's next tick lived here once; it is kept in memory now.
    this.run("DELETE FROM meta WHERE key = 'driver_at'");
  }

  meta(): Map<string, string> {
    const rows = this.run<{ key: string; value: string }>("SELECT key, value FROM meta");

    return new Map(rows.map((row) => [row.key, row.value]));
  }

  found({ creatorId, kind, slug, visibility }: Founding): void {
    this.run(
      "INSERT INTO meta (key, value) VALUES ('creator', ?), ('kind', ?), ('slug', ?), ('visibility', ?)",
      creatorId,
      kind,
      slug,
      visibility,
    );
  }

  // The whole log, oldest first; it also fills the prune index.
  events(): Array<{ position: number; body: string }> {
    const rows = this.run<{ position: number; kind: string | null; body: string }>(
      `SELECT position, CASE WHEN json_valid(body) THEN json_extract(body, '$.kind') END AS kind, body
       FROM event ORDER BY position`,
    );

    this.index = rows.map(({ position, kind }) => ({ position, kind }));

    return rows.map(({ position, body }) => ({ position, body }));
  }

  // The newest `limit` stored events of `kind`, oldest first.
  recentEvents(kind: string, limit: number): Array<string> {
    const rows = this.run<{ body: string }>(
      `SELECT body FROM (
         SELECT position, body FROM event
         WHERE json_valid(body) AND json_extract(body, '$.kind') = ?
         ORDER BY position DESC LIMIT ?
       ) ORDER BY position`,
      kind,
      limit,
    );

    return rows.map((row) => row.body);
  }

  // Stores a step's durable events and drops each kind's oldest past its cap
  // (`primary` is the Room's own kind), in one transaction: if it throws,
  // nothing is stored and the index stays as it was.
  appendEvents(events: ReadonlyArray<StoredEvent>, primary: string): void {
    const appended = [
      ...this.loggedKinds(),
      ...events.map(({ position, kind }) => ({ position, kind })),
    ];

    const pruned = new Set(eventsToPrune(appended.length, () => appended, primary));

    this.storage.transactionSync(() => {
      for (const { position, body } of events) {
        this.run("INSERT INTO event (position, body) VALUES (?, ?)", position, body);
      }

      for (const position of pruned) {
        this.run("DELETE FROM event WHERE position = ?", position);
      }
    });

    this.index = appended.filter((entry) => !pruned.has(entry.position));
  }

  listing(): ListingState {
    const meta = this.meta();
    const status = meta.get("listing") === "listed" ? "listed" : "delisted";
    const seats = meta.get("listing_seats");
    const queued = meta.get("listing_queued");

    const fill =
      seats === undefined || queued === undefined
        ? null
        : { humanSeats: Number(seats), queued: Number(queued) };

    return { status, fill };
  }

  setListing({ status, fill }: ListingState): void {
    this.run("INSERT OR REPLACE INTO meta (key, value) VALUES ('listing', ?)", status);

    if (fill === null) {
      this.run("DELETE FROM meta WHERE key IN ('listing_seats', 'listing_queued')");

      return;
    }

    this.run(
      "INSERT OR REPLACE INTO meta (key, value) VALUES ('listing_seats', ?), ('listing_queued', ?)",
      String(fill.humanSeats),
      String(fill.queued),
    );
  }

  timer(key: "refresh_at"): number | null {
    const value = this.meta().get(key);

    return value === undefined ? null : Number(value);
  }

  setTimer(key: "refresh_at", at: number | null): void {
    if (at === null) {
      this.run("DELETE FROM meta WHERE key = ?", key);

      return;
    }

    this.run("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)", key, String(at));
  }

  vacates(): Array<PendingVacate> {
    const rows = this.run<{ user_id: string; at: number }>("SELECT user_id, at FROM vacate");

    return rows.map((row) => ({ userId: row.user_id, at: row.at }));
  }

  scheduleVacate(userId: string, at: number): void {
    this.run("INSERT OR REPLACE INTO vacate (user_id, at) VALUES (?, ?)", userId, at);
  }

  cancelVacate(userId: string): void {
    this.run("DELETE FROM vacate WHERE user_id = ?", userId);
  }

  // The prune index, read once per wake if `events` hasn't filled it.
  private loggedKinds(): Array<StoredEventKind> {
    this.index ??= this.run<StoredEventKind>(
      "SELECT position, CASE WHEN json_valid(body) THEN json_extract(body, '$.kind') END AS kind FROM event ORDER BY position",
    );

    return this.index;
  }

  // Runs one statement to completion and tallies the rows it touched.
  private run<T extends Row>(query: string, ...bindings: Array<SqlStorageValue>): Array<T> {
    const cursor = this.storage.sql.exec<T>(query, ...bindings);
    const rows = cursor.toArray();

    this.tally.rowsRead += cursor.rowsRead;
    this.tally.rowsWritten += cursor.rowsWritten;

    return rows;
  }
}
