import { createFileRoute } from "@tanstack/react-router";

import { OpenRoomPage } from "@projects/game-shell/open-room-page";
import { roomBackend } from "@/components/rooms/room-endpoint";

import { requireSessionToOpenRooms } from "./-open-room-gate";

export const Route = createFileRoute("/royalty/m/")({
  component: RouteComponent,
  beforeLoad: requireSessionToOpenRooms,
});

function RouteComponent(): React.ReactElement {
  return <OpenRoomPage kind="royalty" backend={roomBackend} />;
}
