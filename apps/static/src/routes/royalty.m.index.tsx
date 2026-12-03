import { useCallback, useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { Button } from "@projects/core-ui/button";
import { newGuestRoomSlug } from "@projects/tic-tac-toe/room-endpoint";
import { guestRoomHost } from "@/components/rooms/guest-rooms";
import { RoomsUnavailable } from "@/components/rooms/rooms-unavailable";

// Guest Rooms live in the Cloudflare rooms-worker: there is no row to create,
// so opening one is picking a fresh slug and going there.
export const Route = createFileRoute("/royalty/m/")({
  component: RouteComponent,
});

function RouteComponent(): React.ReactElement {
  const navigate = useNavigate();

  useEffect(() => {
    document.title = "Royalty online";
  }, []);

  const handleOpen = useCallback(() => {
    void navigate({ to: "/royalty/m/$slug", params: { slug: newGuestRoomSlug() } });
  }, [navigate]);

  if (guestRoomHost === undefined) {
    return <RoomsUnavailable game="royalty" />;
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">Royalty — play with friends</h1>

      <p className="text-muted-foreground text-sm">
        Open a Room, take a seat and share its link. Friends take the other Seats; bots play any
        that are empty. Deal when everyone&apos;s sitting.
      </p>

      <Button onClick={handleOpen}>Open a Room</Button>
    </div>
  );
}
