import type { SeatHolder } from "@projects/room-protocol/room-kind";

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

// Who wrote a step's chat messages, by Seat name, and the chat history
// (`limit` newest of `kind`) whose authors' names are kept.
export type AuthorNames = { holders: ReadonlyArray<SeatHolder>; kind: string; limit: number };

const NO_AUTHORS: AuthorNames = { holders: [], kind: "", limit: 0 };

type Row = Record<string, SqlStorageValue>;

// The SQLite tables behind one RoomObject. `meta` holds the founding facts
// (`creator`, `kind`, `slug`, `visibility`), what the Lobby was last told
// (`listing`, and a table's `listing_seats` / `listing_queued`) and the
// Listing's next refresh (`refresh_at`). `event` is the durable log;
// `vacate` lists Seats to free once their grace runs out; `seat_name` is
// the Seat each author of the chat history last wrote from, so a guest who
// has left is still named by it. The log is capped
// per kind (`eventsToPrune`), the rule the Bun host runs, against an index
// of its positions and kinds kept in memory, so a step never rescans it.
export class RoomStore {
  private readonly storage: DurableObjectStorage;
  // Every stored event's position and kind, oldest first; null until read.
  private index: Array<StoredEventKind> | null = null;
  // `seat_name` by user id; null until read.
  private names: Map<string, SeatHolder> | null = null;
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
      CREATE TABLE IF NOT EXISTS seat_name (
        user_id TEXT PRIMARY KEY, seat INTEGER NOT NULL, name TEXT NOT NULL
      );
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

  // The newest `limit` stored events of `kind`, oldest first, each with
  // who it is from.
  recentEvents(kind: string, limit: number): Array<{ body: string; from: string | null }> {
    return this.run<{ body: string; from: string | null }>(
      `SELECT body, json_extract(body, '$.from') AS "from" FROM (
         SELECT position, body FROM event
         WHERE json_valid(body) AND json_extract(body, '$.kind') = ?
         ORDER BY position DESC LIMIT ?
       ) ORDER BY position`,
      kind,
      limit,
    );
  }

  // Each stored author's Seat name, by user id (read once per wake).
  seatNames(): ReadonlyMap<string, SeatHolder> {
    this.names ??= new Map(
      this.run<{ user_id: string; seat: number; name: string }>(
        "SELECT user_id, seat, name FROM seat_name",
      ).map((row) => [row.user_id, { userId: row.user_id, seat: row.seat, name: row.name }]),
    );

    return this.names;
  }

  // Stores a step's durable events and drops each kind's oldest past its cap
  // (`primary` is the Room's own kind), with its chat authors' Seat names,
  // in one transaction: if it throws, nothing is stored and the index and
  // names stay as they were.
  appendEvents(
    events: ReadonlyArray<StoredEvent>,
    primary: string,
    authors: AuthorNames = NO_AUTHORS,
  ): void {
    const appended = [
      ...this.loggedKinds(),
      ...events.map(({ position, kind }) => ({ position, kind })),
    ];

    const pruned = new Set(eventsToPrune(appended.length, () => appended, primary));

    const names = this.storage.transactionSync(() => {
      for (const { position, body } of events) {
        this.run("INSERT INTO event (position, body) VALUES (?, ?)", position, body);
      }

      for (const position of pruned) {
        this.run("DELETE FROM event WHERE position = ?", position);
      }

      return this.storeSeatNames(authors);
    });

    this.index = appended.filter((entry) => !pruned.has(entry.position));
    this.names = names;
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

  // Stores the authors' Seat names, then forgets every author with no
  // message left among the newest `limit` of `kind` (what a newcomer is
  // shown), so the table never outgrows the chat history. Answers the names
  // as they now stand.
  private storeSeatNames({ holders, kind, limit }: AuthorNames): Map<string, SeatHolder> | null {
    if (holders.length === 0) {
      return this.names;
    }

    for (const { userId, seat, name } of holders) {
      this.run(
        "INSERT OR REPLACE INTO seat_name (user_id, seat, name) VALUES (?, ?, ?)",
        userId,
        seat,
        name,
      );
    }

    const names = new Map(this.seatNames());
    const authors = new Set(this.recentEvents(kind, limit).map((event) => event.from));

    for (const holder of holders) {
      names.set(holder.userId, holder);
    }

    for (const userId of names.keys()) {
      if (!authors.has(userId)) {
        this.run("DELETE FROM seat_name WHERE user_id = ?", userId);
        names.delete(userId);
      }
    }

    return names;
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
