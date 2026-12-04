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

type TimerKey = "driver_at" | "refresh_at";

// The SQLite tables behind one RoomObject. `meta` holds the founding facts
// (`creator`, `kind`, `slug`, `visibility`), what the Lobby was last told
// (`listing`, and a table's `listing_seats` / `listing_queued`) and two timers: the driver's next tick (`driver_at`) and the
// Listing's next refresh (`refresh_at`). `event` is the durable log;
// `vacate` lists Seats to free once their grace runs out. The log is capped
// per kind (`eventsToPrune`), the rule the Bun host runs.
export class RoomStore {
  private readonly sql: SqlStorage;

  constructor(sql: SqlStorage) {
    this.sql = sql;
  }

  migrate(): void {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS event (position INTEGER PRIMARY KEY, body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS vacate (user_id TEXT PRIMARY KEY, at INTEGER NOT NULL);
    `);
  }

  meta(): Map<string, string> {
    const rows = this.sql.exec<{ key: string; value: string }>("SELECT key, value FROM meta");

    return new Map(rows.toArray().map((row) => [row.key, row.value]));
  }

  found({ creatorId, kind, slug, visibility }: Founding): void {
    this.sql.exec(
      "INSERT INTO meta (key, value) VALUES ('creator', ?), ('kind', ?), ('slug', ?), ('visibility', ?)",
      creatorId,
      kind,
      slug,
      visibility,
    );
  }

  events(): Array<{ position: number; body: string }> {
    return this.sql
      .exec<{ position: number; body: string }>(
        "SELECT position, body FROM event ORDER BY position",
      )
      .toArray();
  }

  // The newest `limit` stored events of `kind`, oldest first.
  recentEvents(kind: string, limit: number): Array<string> {
    return this.sql
      .exec<{ body: string }>(
        `SELECT body FROM (
           SELECT position, body FROM event
           WHERE json_valid(body) AND json_extract(body, '$.kind') = ?
           ORDER BY position DESC LIMIT ?
         ) ORDER BY position`,
        kind,
        limit,
      )
      .toArray()
      .map((row) => row.body);
  }

  appendEvent(position: number, body: string): void {
    this.sql.exec("INSERT INTO event (position, body) VALUES (?, ?)", position, body);
  }

  // Drops each kind's oldest events past its cap (`eventsToPrune`); `primary`
  // is the Room's own kind.
  pruneEvents(primary: string): void {
    const total = this.sql.exec<{ total: number }>("SELECT COUNT(*) AS total FROM event").one();

    const readLog = () =>
      this.sql
        .exec<StoredEventKind>(
          "SELECT position, CASE WHEN json_valid(body) THEN json_extract(body, '$.kind') END AS kind FROM event",
        )
        .toArray();

    for (const position of eventsToPrune(total.total, readLog, primary)) {
      this.sql.exec("DELETE FROM event WHERE position = ?", position);
    }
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
    this.sql.exec("INSERT OR REPLACE INTO meta (key, value) VALUES ('listing', ?)", status);

    if (fill === null) {
      this.sql.exec("DELETE FROM meta WHERE key IN ('listing_seats', 'listing_queued')");

      return;
    }

    this.sql.exec(
      "INSERT OR REPLACE INTO meta (key, value) VALUES ('listing_seats', ?), ('listing_queued', ?)",
      String(fill.humanSeats),
      String(fill.queued),
    );
  }

  timer(key: TimerKey): number | null {
    const value = this.meta().get(key);

    return value === undefined ? null : Number(value);
  }

  setTimer(key: TimerKey, at: number | null): void {
    if (at === null) {
      this.sql.exec("DELETE FROM meta WHERE key = ?", key);

      return;
    }

    this.sql.exec("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)", key, String(at));
  }

  vacates(): Array<PendingVacate> {
    return this.sql
      .exec<{ user_id: string; at: number }>("SELECT user_id, at FROM vacate")
      .toArray()
      .map((row) => ({ userId: row.user_id, at: row.at }));
  }

  scheduleVacate(userId: string, at: number): void {
    this.sql.exec("INSERT OR REPLACE INTO vacate (user_id, at) VALUES (?, ?)", userId, at);
  }

  cancelVacate(userId: string): void {
    this.sql.exec("DELETE FROM vacate WHERE user_id = ?", userId);
  }
}
