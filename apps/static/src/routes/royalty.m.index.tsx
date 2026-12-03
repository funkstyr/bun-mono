import { useCallback, useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { Button } from "@projects/core-ui/button";
import { newGuestRoomSlug } from "@projects/tic-tac-toe/room-endpoint";
import type { RoomVisibility } from "@projects/tic-tac-toe/room-endpoint";
import { guestRoomHost } from "@/components/rooms/guest-rooms";
import { OpenGames } from "@/components/rooms/open-games";
import { RoomsUnavailable } from "@/components/rooms/rooms-unavailable";
import { useQuickMatch } from "@/components/rooms/use-quick-match";
import { VisibilitySelector } from "@/components/rooms/visibility-selector";

// Guest Rooms live in the Cloudflare rooms-worker: there is no row to create,
// so opening one is picking a fresh slug and going there.
export const Route = createFileRoute("/royalty/m/")({
  component: RouteComponent,
});

function RouteComponent(): React.ReactElement {
  if (guestRoomHost === undefined) {
    return <RoomsUnavailable game="royalty" />;
  }

  return <PlayOnline roomHost={guestRoomHost} />;
}

function PlayOnline({ roomHost }: { roomHost: string }): React.ReactElement {
  const navigate = useNavigate();

  const quickMatch = useQuickMatch(roomHost, "royalty");

  const [visibility, setVisibility] = useState<RoomVisibility>("private");

  useEffect(() => {
    document.title = "Royalty online";
  }, []);

  const handleOpen = useCallback(() => {
    void navigate({
      to: "/royalty/m/$slug",
      params: { slug: newGuestRoomSlug() },
      search: visibility === "public" ? { visibility } : {},
    });
  }, [navigate, visibility]);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">Royalty — play with friends</h1>

      <p className="text-muted-foreground text-sm">
        Open a Room, take a seat and share its link. Friends take the other Seats; bots play any
        that are empty. A public Room stays in Open games while anyone can sit or queue; Quick match
        takes you to a table with a free Seat, or opens one.
      </p>

      <VisibilitySelector value={visibility} onChange={setVisibility} />

      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={handleOpen}>Open a Room</Button>

        <Button variant="outline" disabled={quickMatch.isPending} onClick={quickMatch.start}>
          Quick match
        </Button>
      </div>

      <OpenGames roomHost={roomHost} quickMatch={quickMatch} kind="royalty" />
    </div>
  );
}
