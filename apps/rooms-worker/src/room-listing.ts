import type { SeatFill } from "@projects/room-protocol/room-kind";

import { LISTING_REFRESH_MS } from "./lobby-directory";
import { LOBBY_NAME } from "./lobby-object";
import type { LobbyObject } from "./lobby-object";
import { logEvent } from "./log";
import type { WorkerRoomKind } from "./room-kinds";
import type { LoadedRoom } from "./room-loader";
import { listingStatus, lobbyCall } from "./room-session";
import type { ListingFacts, ListingState, TableFacts } from "./room-session";
import type { RoomStore } from "./room-store";

// The Room as the Lobby sees it. `slug` is null for Rooms founded before it
// was stored; they are never listed.
export type ListedRoom = Omit<ListingFacts, "connectedGuestIds"> & {
  slug: string | null;
  kind: WorkerRoomKind;
};

// Keeps one Room's Lobby Listing in step with the Room. What the Lobby was
// last told lives in the store, so a Room waking from hibernation doesn't
// repeat itself; while listed, `refresh_at` asks the Room's alarm to confirm
// the Listing before the Lobby's TTL drops it. The Lobby is a convenience: a
// failed call is logged and play goes on.
export class RoomListing {
  private readonly store: RoomStore;
  private readonly namespace: DurableObjectNamespace<LobbyObject>;
  private readonly waitUntil: (promise: Promise<unknown>) => void;
  private told: ListingState;
  private lobby: DurableObjectStub<LobbyObject> | null = null;

  constructor(
    store: RoomStore,
    namespace: DurableObjectNamespace<LobbyObject>,
    waitUntil: (promise: Promise<unknown>) => void,
  ) {
    this.store = store;
    this.namespace = namespace;
    this.waitUntil = waitUntil;
    this.told = store.listing();
  }

  // Works out the Listing from the guests connected right now (never from
  // counts in memory, which hibernation forgets) and tells the Lobby only
  // when what it shows changes: listed or not, and a table's seat fill.
  // The caller arms the alarm.
  sync(room: ListedRoom, connectedGuestIds: ReadonlyArray<string>, now: number): void {
    if (room.slug === null) {
      return;
    }

    const status = listingStatus({ ...room, connectedGuestIds });
    const fill = status === "listed" ? (room.table?.fill ?? null) : null;
    const next: ListingState = { status, fill };
    const call = lobbyCall(this.told, next);

    if (call === null) {
      return;
    }

    this.store.setListing(next);
    this.told = next;
    this.store.setTimer("refresh_at", status === "listed" ? now + LISTING_REFRESH_MS : null);

    // Not awaited: neither a handshake nor a move waits on the Lobby.
    this.waitUntil(this.tell(room.slug, room.kind, call, next.fill));
  }

  // Confirms a still-listed Room's Listing; call `sync` first, so a Room
  // that stopped waiting is delisted instead.
  async refresh(room: ListedRoom, now: number): Promise<void> {
    if (this.told.status !== "listed" || room.slug === null) {
      this.store.setTimer("refresh_at", null);

      return;
    }

    await this.tell(room.slug, room.kind, "list", this.told.fill);
    this.store.setTimer("refresh_at", now + LISTING_REFRESH_MS);
  }

  // Calls share one stub, so a quick list → delist arrives in that order; a
  // stub that has thrown may be broken, so the next call gets a fresh one.
  private async tell(
    slug: string,
    kind: WorkerRoomKind,
    call: "list" | "delist",
    fill: SeatFill | null,
  ): Promise<void> {
    this.lobby ??= this.namespace.getByName(LOBBY_NAME);
    const lobby = this.lobby;

    try {
      if (call === "delist") {
        await lobby.delist(slug);

        return;
      }

      // A full Lobby refuses new Rooms; the next refresh tries again.
      if (!(await lobby.list(slug, kind, fill))) {
        logEvent("lobby_full", { slug }, "warn");
      }
    } catch (error) {
      this.lobby = null;
      logEvent("lobby_sync_failed", { slug, call, error: String(error) }, "error");
    }
  }
}

// The Room as the Lobby sees it now.
export function listedRoom(room: LoadedRoom): ListedRoom {
  const { slug, kind, visibility, creatorId, closed } = room;

  return {
    slug,
    kind,
    visibility,
    creatorId,
    closed,
    hasOpenSeat: room.kindModule.hasOpenSeat?.(room.state) ?? false,
    table: tableFacts(room),
  };
}

// A table with Seats and a queue (Royalty): its fill now and its queue cap.
function tableFacts(room: LoadedRoom): TableFacts | null {
  const table = room.kindModule.table;

  return table === undefined ? null : { fill: table.fill(room.state), queueCap: table.queueCap };
}
