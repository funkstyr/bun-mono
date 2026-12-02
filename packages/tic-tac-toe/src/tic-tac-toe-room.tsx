import type { JSX } from "react";

import { Button } from "@projects/core-ui/button";
import type { StateSnapshotPayload } from "@projects/room-protocol/tictactoe";

import { BoardCell } from "./board-cell";
import { CELL_KEYS } from "./cell-keys";
import { canMove, canRematch, turnPrompt } from "./room-turn";

export type RoomConnection = "connecting" | "open" | "closed";

type TicTacToeRoomProps = {
  // The latest board the Room sent this viewer, or null before the first one.
  snapshot: StateSnapshotPayload | null;
  connection: RoomConnection;
  onMove: (cell: number) => void;
  onRematch: () => void;
};

const CONNECTION_LABEL: Record<RoomConnection, string> = {
  connecting: "Connecting…",
  open: "Live",
  closed: "Reconnecting…",
};

// Multiplayer tic-tac-toe, rendered from the server's snapshot. Dumb by
// design: the app owns the socket, passes each snapshot in and turns clicks
// into intents. The server decides whether a move counts.
export function TicTacToeRoom({
  snapshot,
  connection,
  onMove,
  onRematch,
}: TicTacToeRoomProps): JSX.Element {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-6 px-4 py-8">
      <header className="flex w-full items-center justify-between">
        <h1 className="text-2xl font-semibold">Tic-tac-toe — Room</h1>

        <output className="text-muted-foreground text-xs">{CONNECTION_LABEL[connection]}</output>
      </header>

      {snapshot === null ? (
        <p className="text-muted-foreground py-12 text-center text-sm">Connecting to the board…</p>
      ) : (
        <Board snapshot={snapshot} onMove={onMove} onRematch={onRematch} />
      )}
    </div>
  );
}

type BoardProps = Omit<TicTacToeRoomProps, "connection" | "snapshot"> & {
  snapshot: StateSnapshotPayload;
};

function Board({ snapshot, onMove, onRematch }: BoardProps): JSX.Element {
  const movable = canMove(snapshot);
  const winningLine = snapshot.status.kind === "won" ? new Set<number>(snapshot.status.line) : null;
  const iWon = snapshot.status.kind === "won" && snapshot.status.winner === snapshot.mySide;

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <p className="text-muted-foreground text-xs">
        Game {snapshot.gameNumber} · You are {snapshot.mySide ?? "watching"}
      </p>

      <p aria-live="polite" className="min-h-6 text-center text-sm font-medium">
        {turnPrompt(snapshot)}
      </p>

      <div className="grid w-full grid-cols-3 gap-2">
        {snapshot.board.map((cell, index) => (
          <BoardCell
            key={CELL_KEYS[index]}
            index={index}
            value={cell}
            disabled={cell !== null || !movable}
            highlight={winningLine?.has(index) ? (iWon ? "win" : "loss") : null}
            onClick={onMove}
          />
        ))}
      </div>

      {canRematch(snapshot) ? <Button onClick={onRematch}>Rematch</Button> : null}
    </div>
  );
}
