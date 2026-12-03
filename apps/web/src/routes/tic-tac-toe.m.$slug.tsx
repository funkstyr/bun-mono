import { createFileRoute } from "@tanstack/react-router";

import { validateRoomSearch } from "@projects/game-shell/room-search";
import { TicTacToeRoomPage } from "@projects/game-shell/tic-tac-toe-room-page";
import { roomBackend } from "@/components/rooms/room-endpoint";

export const Route = createFileRoute("/tic-tac-toe/m/$slug")({
  component: RouteComponent,
  validateSearch: validateRoomSearch,
});

function RouteComponent(): React.ReactElement {
  const { slug } = Route.useParams();

  return <TicTacToeRoomPage slug={slug} search={Route.useSearch()} backend={roomBackend} />;
}
