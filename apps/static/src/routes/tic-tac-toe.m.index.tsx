import { useCallback, useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { Button } from "@projects/core-ui/button";
import { newGuestRoomSlug } from "@projects/tic-tac-toe/room-endpoint";
import { guestRoomHost } from "@/components/tic-tac-toe/guest-rooms";
import { RoomsUnavailable } from "@/components/tic-tac-toe/rooms-unavailable";

// Guest Rooms live in the Cloudflare rooms-worker: there is no row to create,
// so opening one is picking a fresh slug and going there.
export const Route = createFileRoute("/tic-tac-toe/m/")({
  component: RouteComponent,
});

function RouteComponent(): React.ReactElement {
  const navigate = useNavigate();

  useEffect(() => {
    document.title = "Tic-tac-toe online — Project Showcase";
  }, []);

  const handleOpen = useCallback(() => {
    void navigate({ to: "/tic-tac-toe/m/$slug", params: { slug: newGuestRoomSlug() } });
  }, [navigate]);

  if (guestRoomHost === undefined) {
    return <RoomsUnavailable />;
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">Tic-tac-toe — play a friend</h1>

      <p className="text-muted-foreground text-sm">
        Open a Room and you play X. Share its link: the first other player to move on O&apos;s turn
        plays O.
      </p>

      <Button onClick={handleOpen}>Open a Room</Button>
    </div>
  );
}
