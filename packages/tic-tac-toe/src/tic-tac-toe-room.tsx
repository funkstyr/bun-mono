import { useMemo } from "react";
import type { JSX } from "react";

import { Button } from "@projects/core-ui/button";
import { GameHeader } from "@projects/core-ui/game-header";
import { ConnectionBadge } from "@projects/room-client/connection-badge";
import { RoomWaitNotice } from "@projects/room-client/room-wait-notice";
import type { RoomConnection } from "@projects/room-client/use-room-socket";
import type { StateSnapshotPayload } from "@projects/room-protocol/tictactoe";

import { BoardCell } from "./board-cell";
import { CELL_KEYS } from "./cell-keys";
import { canMove, canRematch, turnPrompt } from "./room-turn";

type TicTacToeRoomProps = {
  // The latest board the Room sent this viewer, or null before the first one.
  snapshot: StateSnapshotPayload | null;
  connection: RoomConnection;
  onMove: (cell: number) => void;
  onRematch: () => void;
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
  const status = useMemo(() => <ConnectionBadge connection={connection} />, [connection]);

  return (
    <>
      <GameHeader
        title={
          <>
            Tic-tac-toe<span className="max-sm:sr-only"> — Room</span>
          </>
        }
        status={status}
        className="max-w-sm"
      />

      <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-6 px-4 pt-4 pb-8 sm:pt-6">
        {snapshot === null ? (
          <RoomWaitNotice connection={connection} waiting="Connecting to the board…" />
        ) : (
          <Board snapshot={snapshot} onMove={onMove} onRematch={onRematch} />
        )}
      </div>
    </>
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
