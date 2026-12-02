import type { StateSnapshotPayload } from "@projects/room-protocol/tictactoe";

// A newcomer (no side yet) may claim O by moving on O's turn while it's open.
function canClaimO(snap: StateSnapshotPayload): boolean {
  return (
    snap.mySide === null &&
    snap.players.O === null &&
    snap.status.kind === "playing" &&
    snap.status.turn === "O"
  );
}

export function turnPrompt(snap: StateSnapshotPayload): string {
  const { status, mySide } = snap;

  if (status.kind === "draw") {
    return "Draw";
  }

  if (status.kind === "won") {
    if (mySide === null) {
      return `${status.winner} wins`;
    }

    return status.winner === mySide ? "You won!" : "You lost";
  }

  if (status.turn === mySide) {
    return "Your turn";
  }

  if (canClaimO(snap)) {
    return "O is open — make a move to play";
  }

  if (mySide === null && snap.players.O === null) {
    return "Waiting for X to open";
  }

  return `Waiting for ${status.turn}`;
}

export function canMove(snap: StateSnapshotPayload): boolean {
  if (snap.status.kind !== "playing") {
    return false;
  }

  return snap.status.turn === snap.mySide || canClaimO(snap);
}

export function canRematch(snap: StateSnapshotPayload): boolean {
  return snap.status.kind !== "playing" && snap.mySide !== null;
}
