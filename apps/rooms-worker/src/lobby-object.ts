import { DurableObject } from "cloudflare:workers";

import { delist, list, LISTING_TTL_MS, openListings, prune, quickMatch } from "./lobby-directory";
import type { Listing, OpenRoom } from "./lobby-directory";
import { roomKindOf } from "./room-kinds";
import type { WorkerRoomKind } from "./room-kinds";
import type { Env } from "./room-object";
import type { SeatFill } from "./room-session";

// The one name every caller addresses the Lobby by.
export const LOBBY_NAME = "lobby";

// The Lobby: the directory of public Rooms waiting for a player. One object
// for the whole Worker. RoomObjects call `list` / `delist` over RPC, and
// `GET /lobby` reads `open`. The rules live in `lobby-directory.ts`; this
// class only keeps its Listings in SQLite and memory in step.
export class LobbyObject extends DurableObject<Env> {
  private listings: ReadonlyArray<Listing> = [];

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);

    void ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS listing (
          slug TEXT PRIMARY KEY,
          kind TEXT NOT NULL,
          listed_at INTEGER NOT NULL,
          confirmed_at INTEGER NOT NULL
        );
      `);

      this.addFillColumns();

      this.listings = this.load();
    });
  }

  // False when the Lobby is full and refused a new Room. `fill` is a
  // table's seat fill (Royalty), null for kinds without Seats.
  async list(slug: string, kind: WorkerRoomKind, fill: SeatFill | null = null): Promise<boolean> {
    const now = Date.now();
    const next = list(this.listings, { slug, kind, fill }, now);
    const listing = next.find((l) => l.slug === slug);

    if (listing === undefined) {
      return false;
    }

    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO listing (slug, kind, listed_at, confirmed_at, human_seats, queued) VALUES (?, ?, ?, ?, ?, ?)",
      listing.slug,
      listing.kind,
      listing.listedAt,
      listing.confirmedAt,
      listing.fill?.humanSeats ?? null,
      listing.fill?.queued ?? null,
    );

    this.listings = next;

    // An empty Lobby has no alarm; the first Listing starts the clean-up.
    if ((await this.ctx.storage.getAlarm()) === null) {
      await this.ctx.storage.setAlarm(now + LISTING_TTL_MS);
    }

    return true;
  }

  delist(slug: string): void {
    this.ctx.storage.sql.exec("DELETE FROM listing WHERE slug = ?", slug);
    this.listings = delist(this.listings, slug);
  }

  open(kind: WorkerRoomKind): ReadonlyArray<OpenRoom> {
    return openListings(this.listings, kind, Date.now());
  }

  quickMatch(kind: WorkerRoomKind): OpenRoom | null {
    return quickMatch(this.listings, kind, Date.now());
  }

  // Removes Listings past their TTL, and rearms only while some remain.
  override async alarm(): Promise<void> {
    const now = Date.now();
    const live = prune(this.listings, now);

    for (const expired of this.listings.filter((l) => !live.includes(l))) {
      this.ctx.storage.sql.exec("DELETE FROM listing WHERE slug = ?", expired.slug);
    }

    this.listings = live;

    if (live.length > 0) {
      await this.ctx.storage.setAlarm(now + LISTING_TTL_MS);
    }
  }

  // A Lobby stored before seat fill existed gets the columns once; old
  // Listings read back with no fill until their Room re-tells them.
  private addFillColumns(): void {
    const columns = new Set(
      this.ctx.storage.sql
        .exec<{ name: string }>("SELECT name FROM pragma_table_info('listing')")
        .toArray()
        .map((row) => row.name),
    );

    if (!columns.has("human_seats")) {
      this.ctx.storage.sql.exec("ALTER TABLE listing ADD COLUMN human_seats INTEGER");
    }

    if (!columns.has("queued")) {
      this.ctx.storage.sql.exec("ALTER TABLE listing ADD COLUMN queued INTEGER");
    }
  }

  private load(): ReadonlyArray<Listing> {
    const rows = this.ctx.storage.sql.exec<{
      slug: string;
      kind: string;
      listed_at: number;
      confirmed_at: number;
      human_seats: number | null;
      queued: number | null;
    }>("SELECT slug, kind, listed_at, confirmed_at, human_seats, queued FROM listing");

    const listings: Array<Listing> = [];

    // A kind this Worker no longer hosts (after a deploy drops one) is skipped.
    for (const row of rows) {
      const kind = roomKindOf(row.kind);

      if (kind === null) {
        continue;
      }

      listings.push({
        slug: row.slug,
        kind,
        listedAt: row.listed_at,
        confirmedAt: row.confirmed_at,
        fill:
          row.human_seats === null || row.queued === null
            ? null
            : { humanSeats: row.human_seats, queued: row.queued },
      });
    }

    return listings;
  }
}
