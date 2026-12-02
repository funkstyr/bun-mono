import { createFileRoute } from "@tanstack/react-router";

import { TicTacToeRoom } from "@projects/tic-tac-toe/tic-tac-toe-room";
import { useTicTacToeSocket } from "@projects/tic-tac-toe/use-tictactoe-socket";
import { currentRoomSocketOptions } from "@/components/tic-tac-toe/room-endpoint";

// Not auth-gated: anyone with the link watches live as a Spectator. Signed-in
// visitors become Members, and the first one to move on O's turn plays O.
export const Route = createFileRoute("/tic-tac-toe/m/$slug")({
  component: RouteComponent,
});

function RouteComponent(): React.ReactElement {
  const { slug } = Route.useParams();

  // Keyed so moving to another Room starts its socket and board fresh.
  return <LiveRoom key={slug} slug={slug} />;
}

function LiveRoom({ slug }: { slug: string }): React.ReactElement {
  const { connection, snapshot, move, rematch } = useTicTacToeSocket(
    slug,
    currentRoomSocketOptions,
  );

  return (
    <TicTacToeRoom snapshot={snapshot} connection={connection} onMove={move} onRematch={rematch} />
  );
}
