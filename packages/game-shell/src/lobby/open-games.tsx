import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";

import { Button } from "@projects/core-ui/button";
import { buttonVariants } from "@projects/core-ui/button-variants";
import { Toggle } from "@projects/core-ui/toggle";
import { isFullTable, tablesToShow } from "@projects/room-client/open-game-tables";
import { useOpenGames } from "@projects/room-client/use-open-games";
import type { LobbyKind, OpenGame } from "@projects/room-client/use-open-games";
import type { QuickMatch } from "@projects/room-client/use-quick-match";
import { TableFill } from "@projects/royalty/table-fill";

import { ROOM_ROUTE } from "../game-routes";

// "just now" / "2 min" — how long a Room has been listed.
function waitedFor(since: number, now: number): string {
  const minutes = Math.floor((now - since) / 60_000);

  return minutes < 1 ? "just now" : `${minutes} min`;
}

// Public Rooms in the Lobby. Joining one is opening its page: in
// tic-tac-toe the first guest to move on O's turn plays O; at a Royalty
// table a newcomer takes a free bot Seat or joins the queue.
type OpenGamesProps = { roomHost: string; quickMatch: QuickMatch; kind: LobbyKind };

export function OpenGames({ roomHost, quickMatch, kind }: OpenGamesProps): React.ReactElement {
  const { status, rooms, fetchedAt } = useOpenGames(roomHost, kind);

  const [hideFull, setHideFull] = useState(false);

  const shown = tablesToShow(rooms, hideFull);

  return (
    <section aria-labelledby="open-games-heading" className="flex w-full flex-col gap-3 text-left">
      <header className="flex items-center justify-between gap-3">
        <h2 id="open-games-heading" className="text-lg font-semibold">
          Open games
        </h2>

        {kind === "royalty" ? (
          <Toggle size="sm" variant="outline" pressed={hideFull} onPressedChange={setHideFull}>
            Hide full tables
          </Toggle>
        ) : null}
      </header>

      {status === "error" && (
        <p className="text-muted-foreground text-sm">Couldn&apos;t load open games. Retrying…</p>
      )}

      {status === "ready" && shown.length === 0 && (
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

      {shown.length > 0 && (
        <ul className="divide-border flex flex-col divide-y rounded-md border">
          {shown.map((room) => (
            <OpenGameRow key={room.slug} room={room} kind={kind} now={fetchedAt} />
          ))}
        </ul>
      )}
    </section>
  );
}

type OpenGameRowProps = { room: OpenGame; kind: LobbyKind; now: number };

function OpenGameRow({ room, kind, now }: OpenGameRowProps): React.ReactElement {
  const params = useMemo(() => ({ slug: room.slug }), [room.slug]);

  const join = buttonVariants({ size: "sm" });

  if (kind === "royalty") {
    return (
      <li className="flex items-center justify-between gap-3 px-3 py-2">
        <span className="flex items-center gap-3 text-sm">
          Royalty · open {waitedFor(room.waitingSince, now)}
          <TableFill humanSeats={room.humanSeats ?? 0} queued={room.queued ?? 0} />
        </span>

        <Link to={ROOM_ROUTE.royalty} params={params} className={join}>
          {isFullTable(room) ? "Watch" : "Join"}
        </Link>
      </li>
    );
  }

  return (
    <li className="flex items-center justify-between gap-3 px-3 py-2">
      <span className="text-sm">Tic-tac-toe · waiting {waitedFor(room.waitingSince, now)}</span>

      <Link to={ROOM_ROUTE.tictactoe} params={params} className={join}>
        Join
      </Link>
    </li>
  );
}
