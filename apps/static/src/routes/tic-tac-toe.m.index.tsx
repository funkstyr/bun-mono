import { createFileRoute } from "@tanstack/react-router";

import { OpenRoomPage } from "@projects/game-shell/open-room-page";

import { roomBackend } from "../components/room-backend";

// Guest Rooms need no session, so this page isn't gated.
export const Route = createFileRoute("/tic-tac-toe/m/")({
  component: RouteComponent,
});

function RouteComponent(): React.ReactElement {
  return <OpenRoomPage kind="tictactoe" backend={roomBackend} />;
}
