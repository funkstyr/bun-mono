import { createFileRoute } from "@tanstack/react-router";

import { OpenRoomPage } from "@projects/game-shell/open-room-page";
import { roomBackend } from "@/components/rooms/room-endpoint";

import { requireSessionToOpenRooms } from "./-open-room-gate";

export const Route = createFileRoute("/tic-tac-toe/m/")({
  component: RouteComponent,
  beforeLoad: requireSessionToOpenRooms,
});

function RouteComponent(): React.ReactElement {
  return <OpenRoomPage kind="tictactoe" backend={roomBackend} />;
}
