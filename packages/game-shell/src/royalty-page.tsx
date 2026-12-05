import { Link } from "@tanstack/react-router";

import { RoyaltyApp } from "@projects/royalty/royalty-app";

import { OPEN_ROOM_ROUTE } from "./game-routes";
import type { RoomBackend } from "./room-backend";
import { useDocumentTitle } from "./use-document-title";

// Royalty against three bots, with a way to online play when the app has
// somewhere to host Rooms.
export function RoyaltyPage({ backend }: { backend: RoomBackend | undefined }): React.ReactElement {
  useDocumentTitle("Royalty");

  return (
    <div className="flex flex-col">
      <RoyaltyApp />

      {backend !== undefined && (
        <Link
          to={OPEN_ROOM_ROUTE.royalty}
          className="text-muted-foreground self-center pb-8 text-sm underline"
        >
          Play with friends online
        </Link>
      )}
    </div>
  );
}
