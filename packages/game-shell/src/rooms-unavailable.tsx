import { Link } from "@tanstack/react-router";

import type { RoomKind } from "./room-backend";

const BOT_SEARCH = { difficulty: "easy" } as const;

// Shown on Room pages when the app has no Room backend (a static build
// without `VITE_ROOM_HOST`).
export function RoomsUnavailable({ kind }: { kind: RoomKind }): React.ReactElement {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">Online play isn&apos;t available here</h1>

      {kind === "royalty" ? (
        <Link to="/royalty" className="text-muted-foreground text-sm underline">
          Play the bots instead
        </Link>
      ) : (
        <Link
          to="/tic-tac-toe"
          search={BOT_SEARCH}
          className="text-muted-foreground text-sm underline"
        >
          Play the bot instead
        </Link>
      )}
    </div>
  );
}
