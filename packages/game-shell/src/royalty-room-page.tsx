import { RoyaltyRoom } from "@projects/royalty/royalty-room";
import { useRoyaltySocket } from "@projects/royalty/use-royalty-socket";

import type { RoomBackend, SocketOptionsFor } from "./room-backend";
import type { RoomSearch } from "./room-search";
import { RoomsUnavailable } from "./rooms-unavailable";
import { useDocumentTitle } from "./use-document-title";

type RoyaltyRoomPageProps = {
  slug: string;
  search: RoomSearch;
  backend: RoomBackend | undefined;
};

// A live Royalty table. Not auth-gated: anyone with the link watches; a
// Member (or guest, on the rooms-worker) can take an open Seat or queue.
export function RoyaltyRoomPage({
  slug,
  search,
  backend,
}: RoyaltyRoomPageProps): React.ReactElement {
  useDocumentTitle("Royalty online");

  if (backend === undefined) {
    return <RoomsUnavailable kind="royalty" />;
  }

  const socketOptionsFor = backend.socketOptionsFor("royalty", search.visibility);

  // Keyed so moving to another Room starts its socket and Table fresh.
  return <LiveRoom key={slug} slug={slug} socketOptionsFor={socketOptionsFor} />;
}

type LiveRoomProps = { slug: string; socketOptionsFor: SocketOptionsFor };

function LiveRoom({ slug, socketOptionsFor }: LiveRoomProps): React.ReactElement {
  const { connection, table, claim, release, start, play, pass } = useRoyaltySocket(
    slug,
    socketOptionsFor,
  );

  return (
    <RoyaltyRoom
      table={table}
      connection={connection}
      onClaim={claim}
      onRelease={release}
      onStart={start}
      onPlay={play}
      onPass={pass}
    />
  );
}
