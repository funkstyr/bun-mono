import { useMemo } from "react";
import { Link } from "@tanstack/react-router";

import { Button } from "@projects/core-ui/button";
import { buttonVariants } from "@projects/core-ui/button-variants";

import { useOpenGames } from "./use-open-games";
import type { OpenGame } from "./use-open-games";
import type { QuickMatch } from "./use-quick-match";

// "just now" / "2 min" — how long a Room has waited for an opponent.
function waitedFor(since: number, now: number): string {
  const minutes = Math.floor((now - since) / 60_000);

  return minutes < 1 ? "just now" : `${minutes} min`;
}

// Public Rooms in the Lobby. Joining one is opening its page: the first
// guest to move on O's turn plays O.
type OpenGamesProps = { roomHost: string; quickMatch: QuickMatch };

export function OpenGames({ roomHost, quickMatch }: OpenGamesProps): React.ReactElement {
  const { status, rooms, fetchedAt } = useOpenGames(roomHost);

  return (
    <section aria-labelledby="open-games-heading" className="flex w-full flex-col gap-3 text-left">
      <h2 id="open-games-heading" className="text-lg font-semibold">
        Open games
      </h2>

      {status === "error" && (
        <p className="text-muted-foreground text-sm">Couldn&apos;t load open games. Retrying…</p>
      )}

      {status === "ready" && rooms.length === 0 && (
        <div className="flex flex-col items-start gap-2 rounded-md border border-dashed p-4">
          <p className="text-muted-foreground text-sm">
            No one is waiting right now. Quick match opens a public Room, and the next player
            looking joins you.
          </p>

          <Button size="sm" disabled={quickMatch.isPending} onClick={quickMatch.start}>
            Quick match
          </Button>
        </div>
      )}

      {rooms.length > 0 && (
        <ul className="divide-border flex flex-col divide-y rounded-md border">
          {rooms.map((room) => (
            <OpenGameRow key={room.slug} room={room} now={fetchedAt} />
          ))}
        </ul>
      )}
    </section>
  );
}

function OpenGameRow({ room, now }: { room: OpenGame; now: number }): React.ReactElement {
  const params = useMemo(() => ({ slug: room.slug }), [room.slug]);

  return (
    <li className="flex items-center justify-between gap-3 px-3 py-2">
      <span className="text-sm">Tic-tac-toe · waiting {waitedFor(room.waitingSince, now)}</span>

      <Link to="/tic-tac-toe/m/$slug" params={params} className={buttonVariants({ size: "sm" })}>
        Join
      </Link>
    </li>
  );
}
