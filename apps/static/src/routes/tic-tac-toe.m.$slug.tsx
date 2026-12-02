import { createFileRoute } from "@tanstack/react-router";

import { TicTacToeRoom } from "@projects/tic-tac-toe/tic-tac-toe-room";
import { useTicTacToeSocket } from "@projects/tic-tac-toe/use-tictactoe-socket";
import { guestRoomHost, guestRoomSocketOptions } from "@/components/tic-tac-toe/guest-rooms";
import { RoomsUnavailable } from "@/components/tic-tac-toe/rooms-unavailable";

// Anyone with the link joins as a guest; the first one to move on O's turn
// plays O, and later visitors watch.
export const Route = createFileRoute("/tic-tac-toe/m/$slug")({
  component: RouteComponent,
});

function RouteComponent(): React.ReactElement {
  const { slug } = Route.useParams();

  if (guestRoomHost === undefined) {
    return <RoomsUnavailable />;
  }

  // Keyed so moving to another Room starts its socket and board fresh.
  return <LiveRoom key={slug} slug={slug} />;
}

function LiveRoom({ slug }: { slug: string }): React.ReactElement {
  const { connection, snapshot, move, rematch } = useTicTacToeSocket(slug, guestRoomSocketOptions);

  return (
    <TicTacToeRoom snapshot={snapshot} connection={connection} onMove={move} onRematch={rematch} />
  );
}
