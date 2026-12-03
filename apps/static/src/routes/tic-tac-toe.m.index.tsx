import { useCallback, useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { Button } from "@projects/core-ui/button";
import { newGuestRoomSlug } from "@projects/room-client/room-endpoint";
import type { RoomVisibility } from "@projects/room-client/room-endpoint";
import { useQuickMatch } from "@projects/room-client/use-quick-match";
import type { QuickMatchRoom } from "@projects/room-client/use-quick-match";
import { guestRoomHost } from "@/components/rooms/guest-rooms";
import { OpenGames } from "@/components/rooms/open-games";
import { RoomsUnavailable } from "@/components/rooms/rooms-unavailable";
import { VisibilitySelector } from "@/components/rooms/visibility-selector";

// Guest Rooms live in the Cloudflare rooms-worker: there is no row to create,
// so opening one is picking a fresh slug and going there.
export const Route = createFileRoute("/tic-tac-toe/m/")({
  component: RouteComponent,
});

function RouteComponent(): React.ReactElement {
  if (guestRoomHost === undefined) {
    return <RoomsUnavailable />;
  }

  return <PlayOnline roomHost={guestRoomHost} />;
}

function PlayOnline({ roomHost }: { roomHost: string }): React.ReactElement {
  const navigate = useNavigate();

  const goToRoom = useCallback(
    ({ slug, search }: QuickMatchRoom) => {
      void navigate({ to: "/tic-tac-toe/m/$slug", params: { slug }, search });
    },
    [navigate],
  );

  const quickMatch = useQuickMatch(roomHost, "tictactoe", goToRoom);

  const [visibility, setVisibility] = useState<RoomVisibility>("private");

  useEffect(() => {
    document.title = "Tic-tac-toe online — Project Showcase";
  }, []);

  const handleOpen = useCallback(() => {
    goToRoom({ slug: newGuestRoomSlug(), search: visibility === "public" ? { visibility } : {} });
  }, [goToRoom, visibility]);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">Tic-tac-toe — play online</h1>

      <p className="text-muted-foreground text-sm">
        Open a Room and you play X. A private Room is reached only by its link, so share it with a
        friend. A public Room is listed in Open games until someone joins; Quick match joins the one
        that has waited longest, or opens one for you. The first other player to move on O&apos;s
        turn plays O.
      </p>

      <VisibilitySelector value={visibility} onChange={setVisibility} />

      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={handleOpen}>Open a Room</Button>

        <Button variant="outline" disabled={quickMatch.isPending} onClick={quickMatch.start}>
          Quick match
        </Button>
      </div>

      <OpenGames roomHost={roomHost} quickMatch={quickMatch} kind="tictactoe" />
    </div>
  );
}
