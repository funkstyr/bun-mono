import { TicTacToeRoom } from "@projects/tic-tac-toe/tic-tac-toe-room";
import { useTicTacToeSocket } from "@projects/tic-tac-toe/use-tictactoe-socket";

import type { RoomBackend, SocketOptionsFor } from "./room-backend";
import type { RoomSearch } from "./room-search";
import { RoomsUnavailable } from "./rooms-unavailable";
import { useDocumentTitle } from "./use-document-title";

type TicTacToeRoomPageProps = {
  slug: string;
  search: RoomSearch;
  backend: RoomBackend | undefined;
};

// A live tic-tac-toe Room. Not auth-gated: anyone with the link joins (a
// Member on the Bun server, a guest on the rooms-worker); the first one to
// move on O's turn plays O, and later visitors watch.
export function TicTacToeRoomPage({
  slug,
  search,
  backend,
}: TicTacToeRoomPageProps): React.ReactElement {
  useDocumentTitle("Tic-tac-toe online");

  if (backend === undefined) {
    return <RoomsUnavailable kind="tictactoe" />;
  }

  const socketOptionsFor = backend.socketOptionsFor("tictactoe", search.visibility);

  // Keyed so moving to another Room starts its socket and board fresh.
  return <LiveRoom key={slug} slug={slug} socketOptionsFor={socketOptionsFor} />;
}

type LiveRoomProps = { slug: string; socketOptionsFor: SocketOptionsFor };

function LiveRoom({ slug, socketOptionsFor }: LiveRoomProps): React.ReactElement {
  const { connection, snapshot, move, rematch } = useTicTacToeSocket(slug, socketOptionsFor);

  return (
    <TicTacToeRoom snapshot={snapshot} connection={connection} onMove={move} onRematch={rematch} />
  );
}
