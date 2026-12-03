import { createFileRoute } from "@tanstack/react-router";
import { type } from "arktype";

import { TicTacToeRoom } from "@projects/tic-tac-toe/tic-tac-toe-room";
import { useTicTacToeSocket } from "@projects/tic-tac-toe/use-tictactoe-socket";
import {
  guestRoomHost,
  guestRoomSocketOptions,
  publicGuestRoomSocketOptions,
} from "@/components/tic-tac-toe/guest-rooms";
import { RoomsUnavailable } from "@/components/tic-tac-toe/rooms-unavailable";

const roomSearchSchema = type({ "visibility?": "'public' | undefined" });

type RoomSearch = { visibility?: "public" };

// Anyone with the link joins as a guest; the first one to move on O's turn
// plays O, and later visitors watch. `?visibility=public` is set only by the
// guest opening a public Room; the rooms-worker ignores it once the Room
// exists, so a shared link carrying it changes nothing.
export const Route = createFileRoute("/tic-tac-toe/m/$slug")({
  component: RouteComponent,
  validateSearch: (search): RoomSearch => {
    const parsed = roomSearchSchema(search);

    return parsed instanceof type.errors || parsed.visibility === undefined
      ? {}
      : { visibility: parsed.visibility };
  },
});

function RouteComponent(): React.ReactElement {
  const { slug } = Route.useParams();
  const { visibility } = Route.useSearch();

  if (guestRoomHost === undefined) {
    return <RoomsUnavailable />;
  }

  // Keyed so moving to another Room starts its socket and board fresh.
  return <LiveRoom key={slug} slug={slug} isPublic={visibility === "public"} />;
}

function LiveRoom({ slug, isPublic }: { slug: string; isPublic: boolean }): React.ReactElement {
  const { connection, snapshot, move, rematch } = useTicTacToeSocket(
    slug,
    isPublic ? publicGuestRoomSocketOptions : guestRoomSocketOptions,
  );

  return (
    <TicTacToeRoom snapshot={snapshot} connection={connection} onMove={move} onRematch={rematch} />
  );
}
