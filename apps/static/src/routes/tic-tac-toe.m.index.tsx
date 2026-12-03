import { useCallback, useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { Button } from "@projects/core-ui/button";
import { newGuestRoomSlug } from "@projects/tic-tac-toe/room-endpoint";
import type { RoomVisibility } from "@projects/tic-tac-toe/room-endpoint";
import { guestRoomHost } from "@/components/tic-tac-toe/guest-rooms";
import { OpenGames } from "@/components/tic-tac-toe/open-games";
import { RoomsUnavailable } from "@/components/tic-tac-toe/rooms-unavailable";
import { VisibilitySelector } from "@/components/tic-tac-toe/visibility-selector";

// Guest Rooms live in the Cloudflare rooms-worker: there is no row to create,
// so opening one is picking a fresh slug and going there.
export const Route = createFileRoute("/tic-tac-toe/m/")({
  component: RouteComponent,
});

function RouteComponent(): React.ReactElement {
  const navigate = useNavigate();

  const [visibility, setVisibility] = useState<RoomVisibility>("private");

  useEffect(() => {
    document.title = "Tic-tac-toe online — Project Showcase";
  }, []);

  const handleOpen = useCallback(() => {
    void navigate({
      to: "/tic-tac-toe/m/$slug",
      params: { slug: newGuestRoomSlug() },
      search: visibility === "public" ? { visibility } : {},
    });
  }, [navigate, visibility]);

  if (guestRoomHost === undefined) {
    return <RoomsUnavailable />;
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">Tic-tac-toe — play online</h1>

      <p className="text-muted-foreground text-sm">
        Open a Room and you play X. A private Room is reached only by its link, so share it with a
        friend. A public Room is listed in Open games until someone joins. The first other player to
        move on O&apos;s turn plays O.
      </p>

      <VisibilitySelector value={visibility} onChange={setVisibility} />

      <Button onClick={handleOpen}>Open a Room</Button>

      <OpenGames roomHost={guestRoomHost} />
    </div>
  );
}
