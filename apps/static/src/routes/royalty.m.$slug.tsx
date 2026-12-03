import { createFileRoute } from "@tanstack/react-router";
import { type } from "arktype";

import { RoyaltyRoom } from "@projects/royalty/royalty-room";
import { useRoyaltySocket } from "@projects/royalty/use-royalty-socket";
import {
  guestRoomHost,
  guestRoyaltySocketOptions,
  publicGuestRoyaltySocketOptions,
} from "@/components/rooms/guest-rooms";
import { RoomsUnavailable } from "@/components/rooms/rooms-unavailable";

const roomSearchSchema = type({ "visibility?": "'public' | undefined" });

type RoomSearch = { visibility?: "public" };

// Anyone with the link joins as a guest: they can take an open Seat, queue,
// or watch. `?visibility=public` is set only by the guest opening a public
// Room; the rooms-worker ignores it once the Room exists.
export const Route = createFileRoute("/royalty/m/$slug")({
  component: RouteComponent,
  validateSearch: (search): RoomSearch => {
    const parsed = roomSearchSchema(search);

    return parsed instanceof type.errors || parsed.visibility === undefined
      ? {}
      : { visibility: parsed.visibility };
  },
});

function RouteComponent(): React.ReactElement {
  const { slug } = Route.useParams();
  const { visibility } = Route.useSearch();

  if (guestRoomHost === undefined) {
    return <RoomsUnavailable game="royalty" />;
  }

  // Keyed so moving to another Room starts its socket and Table fresh.
  return <LiveRoom key={slug} slug={slug} isPublic={visibility === "public"} />;
}

function LiveRoom({ slug, isPublic }: { slug: string; isPublic: boolean }): React.ReactElement {
  const { connection, table, claim, release, start, play, pass } = useRoyaltySocket(
    slug,
    isPublic ? publicGuestRoyaltySocketOptions : guestRoyaltySocketOptions,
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
