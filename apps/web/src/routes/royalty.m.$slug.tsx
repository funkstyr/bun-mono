import { createFileRoute } from "@tanstack/react-router";

import { validateRoomSearch } from "@projects/game-shell/room-search";
import { RoyaltyRoomPage } from "@projects/game-shell/royalty-room-page";
import { roomBackend } from "@/components/rooms/room-endpoint";

export const Route = createFileRoute("/royalty/m/$slug")({
  component: RouteComponent,
  validateSearch: validateRoomSearch,
});

function RouteComponent(): React.ReactElement {
  const { slug } = Route.useParams();

  return <RoyaltyRoomPage slug={slug} search={Route.useSearch()} backend={roomBackend} />;
}
