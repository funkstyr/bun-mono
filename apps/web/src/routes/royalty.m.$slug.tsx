import { createFileRoute } from "@tanstack/react-router";

import { RoyaltyRoom } from "@projects/royalty/royalty-room";
import { useRoyaltySocket } from "@/components/royalty/use-royalty-socket";

// Not auth-gated, like `/chat/r/:slug`: anyone with the link watches the
// Room's Game live as a Spectator.
export const Route = createFileRoute("/royalty/m/$slug")({
  component: RouteComponent,
});

function RouteComponent(): React.ReactElement {
  const { slug } = Route.useParams();

  // Keyed so moving to another Room starts its socket and Table fresh.
  return <LiveRoom key={slug} slug={slug} />;
}

function LiveRoom({ slug }: { slug: string }): React.ReactElement {
  const { connection, table } = useRoyaltySocket(slug);

  return <RoyaltyRoom table={table} connection={connection} />;
}
