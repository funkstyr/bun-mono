import { createFileRoute } from "@tanstack/react-router";

import { TicTacToePage } from "@projects/game-shell/tic-tac-toe-page";
import { validateTicTacToeSearch } from "@projects/game-shell/tic-tac-toe-search";
import { roomBackend } from "@/components/rooms/room-endpoint";

export const Route = createFileRoute("/tic-tac-toe/")({
  component: RouteComponent,
  validateSearch: validateTicTacToeSearch,
});

function RouteComponent(): React.ReactElement {
  return <TicTacToePage search={Route.useSearch()} backend={roomBackend} />;
}
