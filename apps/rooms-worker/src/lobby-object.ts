import { DurableObject } from "cloudflare:workers";

import { delist, list, openListings } from "./lobby-directory";
import type { Listing, OpenRoom } from "./lobby-directory";
import { roomKindOf } from "./room-kinds";
import type { WorkerRoomKind } from "./room-kinds";
import type { Env } from "./room-object";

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

      this.listings = this.load();
    });
  }

  list(slug: string, kind: WorkerRoomKind): void {
    const next = list(this.listings, { slug, kind }, Date.now());
    const listing = next.find((l) => l.slug === slug);

    if (listing === undefined) {
      return;
    }

    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO listing (slug, kind, listed_at, confirmed_at) VALUES (?, ?, ?, ?)",
      listing.slug,
      listing.kind,
      listing.listedAt,
      listing.confirmedAt,
    );

    this.listings = next;
  }

  delist(slug: string): void {
    this.ctx.storage.sql.exec("DELETE FROM listing WHERE slug = ?", slug);
    this.listings = delist(this.listings, slug);
  }

  open(kind: WorkerRoomKind): ReadonlyArray<OpenRoom> {
    return openListings(this.listings, kind);
  }

  private load(): ReadonlyArray<Listing> {
    const rows = this.ctx.storage.sql.exec<{
      slug: string;
      kind: string;
      listed_at: number;
      confirmed_at: number;
    }>("SELECT slug, kind, listed_at, confirmed_at FROM listing");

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
      });
    }

    return listings;
  }
}
