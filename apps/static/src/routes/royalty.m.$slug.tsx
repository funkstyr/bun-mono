import { createFileRoute } from "@tanstack/react-router";

import { RoyaltyRoom } from "@projects/royalty/royalty-room";
import { useRoyaltySocket } from "@projects/royalty/use-royalty-socket";
import { guestRoomHost, guestRoyaltySocketOptions } from "@/components/rooms/guest-rooms";
import { RoomsUnavailable } from "@/components/rooms/rooms-unavailable";

// Anyone with the link joins as a guest: they can take an open Seat or watch.
export const Route = createFileRoute("/royalty/m/$slug")({
  component: RouteComponent,
});

function RouteComponent(): React.ReactElement {
  const { slug } = Route.useParams();

  if (guestRoomHost === undefined) {
    return <RoomsUnavailable game="royalty" />;
  }

  // Keyed so moving to another Room starts its socket and Table fresh.
  return <LiveRoom key={slug} slug={slug} />;
}

function LiveRoom({ slug }: { slug: string }): React.ReactElement {
  const { connection, table, claim, release, start, play, pass } = useRoyaltySocket(
    slug,
    guestRoyaltySocketOptions,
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
