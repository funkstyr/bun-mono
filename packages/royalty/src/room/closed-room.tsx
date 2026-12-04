import type { JSX } from "react";
import { useCallback, useState } from "react";

import { Button } from "@projects/core-ui/button";

import { SessionSummaryModal } from "../session-summary-modal";
import type { SessionSummary } from "../storage";

// What a viewer can do from a closed Room: the host plays again; once they
// have, everyone (the host back here too) can join the next game.
type NextRoomActions = {
  host: boolean;
  // The Room the host opened after closing this one, once they have.
  nextRoom: string | null;
  onPlayAgain?: (() => void) | undefined;
  playAgainPending: boolean;
  onJoinNextRoom?: ((slug: string) => void) | undefined;
};

type ClosedRoomProps = NextRoomActions & { summary: SessionSummary };

// The Room after its host closed it: the viewer's session summary, which
// they can dismiss and bring back, and where to play next.
export function ClosedRoom({ summary, ...next }: ClosedRoomProps): JSX.Element {
  const [open, setOpen] = useState(true);

  const show = useCallback(() => setOpen(true), []);

  const hide = useCallback(() => setOpen(false), []);

  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center text-sm">
      <p className="text-muted-foreground">The host closed this Room.</p>

      <div className="flex flex-wrap justify-center gap-2">
        {open ? null : <NextRoomButton {...next} />}

        <Button variant="outline" onClick={show}>
          Session summary
        </Button>
      </div>

      {open ? (
        <SessionSummaryModal summary={summary} onClose={hide}>
          <NextRoomButton {...next} />
        </SessionSummaryModal>
      ) : null}
    </div>
  );
}

function NextRoomButton({
  host,
  nextRoom,
  onPlayAgain,
  playAgainPending,
  onJoinNextRoom,
}: NextRoomActions): JSX.Element | null {
  const join = useCallback(() => {
    if (nextRoom !== null) {
      onJoinNextRoom?.(nextRoom);
    }
  }, [nextRoom, onJoinNextRoom]);

  if (nextRoom !== null && onJoinNextRoom !== undefined) {
    return <Button onClick={join}>Join the next game</Button>;
  }

  if (host && nextRoom === null && onPlayAgain !== undefined) {
    return (
      <Button disabled={playAgainPending} onClick={onPlayAgain}>
        Play again
      </Button>
    );
  }

  return null;
}
