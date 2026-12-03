import type { WorkerRoomKind } from "./room-kinds";

// The pure half of the Lobby: the directory of public Rooms waiting for a
// player. The Lobby Durable Object stores Listings; the rules live here.

// One public Room in the Lobby. Deliberately carries nothing about who
// opened it: no player id, no guest secret, no free text.
export type Listing = {
  slug: string;
  kind: WorkerRoomKind;
  listedAt: number;
  confirmedAt: number;
};

// A Listing not confirmed for this long is treated as gone: its Room
// crashed, or lost a Lobby call, and stopped refreshing.
export const LISTING_TTL_MS = 10 * 60_000;

// How often a listed Room confirms its Listing: well inside the TTL, so a
// missed refresh or two doesn't drop a Room that is still waiting.
export const LISTING_REFRESH_MS = 60_000;

function isLive(listing: Listing, now: number): boolean {
  return now - listing.confirmedAt < LISTING_TTL_MS;
}

// The most live Listings the Lobby holds, so a flood of public Rooms can't
// grow its storage without bound. Past this, new Listings are refused;
// existing ones are never pushed out.
export const MAX_LISTINGS = 500;

// How many open Rooms one Lobby read returns.
export const OPEN_PAGE_SIZE = 50;

export type OpenRoom = { slug: string; kind: WorkerRoomKind; waitingSince: number };

// Adds a Listing for the Room, or refreshes it. A Room already listed keeps
// its original listing time, so a refresh never pushes it to the back of the
// queue. When the Lobby is full a new Room is refused: the Listings come back
// unchanged, without it.
export function list(
  listings: ReadonlyArray<Listing>,
  room: { slug: string; kind: WorkerRoomKind },
  now: number,
): ReadonlyArray<Listing> {
  const existing = listings.find((l) => l.slug === room.slug);
  const full = listings.filter((l) => isLive(l, now)).length >= MAX_LISTINGS;

  if (existing === undefined && full) {
    return listings;
  }

  const listing: Listing = { ...room, listedAt: existing?.listedAt ?? now, confirmedAt: now };

  return [...listings.filter((l) => l.slug !== room.slug), listing];
}

export function openListings(
  listings: ReadonlyArray<Listing>,
  kind: WorkerRoomKind,
  now: number,
): ReadonlyArray<OpenRoom> {
  return listings
    .filter((l) => l.kind === kind && isLive(l, now))
    .toSorted((a, b) => a.listedAt - b.listedAt)
    .slice(0, OPEN_PAGE_SIZE)
    .map((l) => ({ slug: l.slug, kind: l.kind, waitingSince: l.listedAt }));
}

export function delist(listings: ReadonlyArray<Listing>, slug: string): ReadonlyArray<Listing> {
  return listings.filter((l) => l.slug !== slug);
}

// Drops the Listings past their TTL, so the Lobby's storage doesn't keep
// Rooms that stopped refreshing.
export function prune(listings: ReadonlyArray<Listing>, now: number): ReadonlyArray<Listing> {
  return listings.filter((l) => isLive(l, now));
}

// The Room a guest asking for "any game" should join: the one that has
// waited longest, among live Listings of the kind. Null when none waits.
export function quickMatch(
  listings: ReadonlyArray<Listing>,
  kind: WorkerRoomKind,
  now: number,
): OpenRoom | null {
  return openListings(listings, kind, now)[0] ?? null;
}
