import type { JSX } from "react";
import { useState } from "react";

import { Confetti } from "@projects/core-ui/confetti";
import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import { TITLE_LABEL } from "../seat/seat-utils";
import { crownedGame, viewerTitle } from "./celebration";

type TableProps = { table: StateSnapshotPayload };

// The viewer's own finish once a Game is decided, as in solo: a King is
// told so in the primary colour, a Joker gets the small badge, and anyone
// else a muted line. Spectators get nothing here; every Seat shows its Title.
export function GameResult({ table }: TableProps): JSX.Element | null {
  const title = viewerTitle(table);

  if (title === null) {
    return null;
  }

  if (title === "king") {
    return <p className="text-primary text-sm font-semibold">{"You're King!"}</p>;
  }

  if (title === "joker") {
    return (
      <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs font-medium">
        Joker — better luck next round
      </span>
    );
  }

  return <p className="text-muted-foreground text-sm">You finished {TITLE_LABEL[title]}</p>;
}

// Confetti for a Game the viewer won as King, as in solo. It fires once per
// such Game and plays out even as the next deal arrives, so it stays mounted
// (keyed by the Game) rather than following the Table's phase.
export function KingConfetti({ table }: TableProps): JSX.Element | null {
  const [crowned, setCrowned] = useState<number | null>(null);

  const now = crownedGame(table);

  if (now !== null && now !== crowned) {
    setCrowned(now);
  }

  if (crowned === null) {
    return null;
  }

  return (
    <div aria-hidden data-testid="king-confetti" className="pointer-events-none fixed inset-0 z-40">
      <Confetti key={crowned} />
    </div>
  );
}
