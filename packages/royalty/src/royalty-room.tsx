import type { JSX } from "react";

import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import { PlayLog } from "./play-log";
import { OpponentSeat } from "./seat/opponent-seat";
import { TopHand } from "./top-hand";

export type RoomConnection = "connecting" | "open" | "closed";

type RoyaltyRoomProps = {
  // The latest Table the Room sent this viewer, or null before the first one.
  table: StateSnapshotPayload | null;
  connection: RoomConnection;
};

// Multiplayer Royalty, rendered from the server's Table. Dumb by design: the
// app owns the socket and passes each `royalty.state_snapshot` in. Everyone
// watches for now; seats are bots until humans can claim them.
export function RoyaltyRoom({ table, connection }: RoyaltyRoomProps): JSX.Element {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <header className="flex w-full items-center justify-between">
        <h1 className="text-2xl font-semibold">Royalty — Room</h1>
        <div className="flex items-center gap-3 text-xs">
          {table !== null && table.gameNumber > 0 ? (
            <span className="text-muted-foreground">Game {table.gameNumber}</span>
          ) : null}
          <output className="text-muted-foreground">{CONNECTION_LABEL[connection]}</output>
        </div>
      </header>

      <TableBody table={table} />
    </div>
  );
}

const CONNECTION_LABEL: Record<RoomConnection, string> = {
  connecting: "Connecting…",
  open: "Watching live",
  closed: "Reconnecting…",
};

function TableBody({ table }: { table: StateSnapshotPayload | null }): JSX.Element {
  if (table === null) {
    return <Notice text="Connecting to the table…" />;
  }

  if (table.phase === "waiting") {
    return <Notice text="Dealing the first Game…" />;
  }

  return (
    <div className="flex w-full flex-col gap-4 lg:flex-row lg:items-start">
      <div className="flex min-w-0 flex-1 flex-col items-center gap-6">
        <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
          {table.seats.map((seat) => (
            <OpponentSeat
              key={seat.seat}
              seat={seat.seat}
              cardCount={seat.cardCount}
              active={seat.seat === table.turn}
              finished={seat.finished}
              passing={seat.passed}
              titles={table.titles}
            />
          ))}
        </div>

        <TopHand top={table.top} lastPlayer={table.lastPlayer} />

        {table.phase === "between_games" ? (
          <p className="text-muted-foreground text-sm">Next Game starting…</p>
        ) : null}
      </div>

      <aside className="w-full lg:sticky lg:top-4 lg:w-72 lg:shrink-0">
        <PlayLog log={table.log} humanSeat={table.mySeat} />
      </aside>
    </div>
  );
}

function Notice({ text }: { text: string }): JSX.Element {
  return <p className="text-muted-foreground py-12 text-center text-sm">{text}</p>;
}
