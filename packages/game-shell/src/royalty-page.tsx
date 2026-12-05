import { useCallback, useMemo } from "react";
import { Link, useNavigate } from "@tanstack/react-router";

import { GameAction } from "@projects/core-ui/game-header";
import { RoyaltyApp } from "@projects/royalty/royalty-app";

import { OPEN_ROOM_ROUTE } from "./game-routes";
import type { RoomBackend } from "./room-backend";
import { useDocumentTitle } from "./use-document-title";

const PLAY_ONLINE = "Play with friends online";

// Royalty against three bots, with a way to online play when the app has somewhere to host
// Rooms: in the Game actions, and under the Table from 640px of game area (below it the Table
// is the whole screen, so the link would only scroll it under the header).
export function RoyaltyPage({ backend }: { backend: RoomBackend | undefined }): React.ReactElement {
  useDocumentTitle("Royalty");

  const navigate = useNavigate();

  const playOnline = useCallback(() => {
    void navigate({ to: OPEN_ROOM_ROUTE.royalty });
  }, [navigate]);

  const online = backend !== undefined;

  const actions = useMemo(
    () => (online ? <GameAction onSelect={playOnline}>{PLAY_ONLINE}</GameAction> : null),
    [online, playOnline],
  );

  return (
    <div className="@container flex flex-col">
      <RoyaltyApp actions={actions} />

      {online && (
        <Link
          to={OPEN_ROOM_ROUTE.royalty}
          className="text-muted-foreground self-center pb-8 text-sm underline @max-[40rem]:hidden"
        >
          {PLAY_ONLINE}
        </Link>
      )}
    </div>
  );
}
