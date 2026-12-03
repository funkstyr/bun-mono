import { createFileRoute } from "@tanstack/react-router";

import { RoyaltyRoom } from "@projects/royalty/royalty-room";
import { useRoyaltySocket } from "@projects/royalty/use-royalty-socket";
import { currentRoyaltySocketOptions } from "@/components/rooms/room-endpoint";

// Not auth-gated, like `/chat/r/:slug`: anyone with the link watches the
// Room live. Signed-in Members (or guests, on the rooms-worker) can take an
// open Seat and play.
export const Route = createFileRoute("/royalty/m/$slug")({
  component: RouteComponent,
});

function RouteComponent(): React.ReactElement {
  const { slug } = Route.useParams();

  // Keyed so moving to another Room starts its socket and Table fresh.
  return <LiveRoom key={slug} slug={slug} />;
}

function LiveRoom({ slug }: { slug: string }): React.ReactElement {
  const { connection, table, claim, release, start, play, pass } = useRoyaltySocket(
    slug,
    currentRoyaltySocketOptions,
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
