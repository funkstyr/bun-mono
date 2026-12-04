import { createFileRoute } from "@tanstack/react-router";

import { RoyaltyPage } from "@projects/game-shell/royalty-page";
import { roomBackend } from "@/components/rooms/room-endpoint";

export const Route = createFileRoute("/royalty/")({
  component: RouteComponent,
});

function RouteComponent(): React.ReactElement {
  return <RoyaltyPage backend={roomBackend} />;
}
