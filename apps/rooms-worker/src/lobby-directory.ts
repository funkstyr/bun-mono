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

// How many open Rooms one Lobby read returns.
export const OPEN_PAGE_SIZE = 50;

export type OpenRoom = { slug: string; kind: WorkerRoomKind; waitingSince: number };

// Adds a Listing for the Room. A Room already listed keeps its original
// listing time, so a refresh never pushes it to the back of the queue.
export function list(
  listings: ReadonlyArray<Listing>,
  room: { slug: string; kind: WorkerRoomKind },
  now: number,
): ReadonlyArray<Listing> {
  const existing = listings.find((l) => l.slug === room.slug);
  const listing: Listing = { ...room, listedAt: existing?.listedAt ?? now, confirmedAt: now };

  return [...listings.filter((l) => l.slug !== room.slug), listing];
}

export function openListings(
  listings: ReadonlyArray<Listing>,
  kind: WorkerRoomKind,
): ReadonlyArray<OpenRoom> {
  return listings
    .filter((l) => l.kind === kind)
    .toSorted((a, b) => a.listedAt - b.listedAt)
    .slice(0, OPEN_PAGE_SIZE)
    .map((l) => ({ slug: l.slug, kind: l.kind, waitingSince: l.listedAt }));
}

export function delist(listings: ReadonlyArray<Listing>, slug: string): ReadonlyArray<Listing> {
  return listings.filter((l) => l.slug !== slug);
}
