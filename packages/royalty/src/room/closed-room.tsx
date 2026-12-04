import type { JSX } from "react";
import { useCallback, useState } from "react";

import { Button } from "@projects/core-ui/button";

import { SessionSummaryModal } from "../session-summary-modal";
import type { SessionSummary } from "../storage";

type ClosedRoomProps = { summary: SessionSummary };

// The Room after its host closed it: the viewer's session summary, which
// they can dismiss and bring back.
export function ClosedRoom({ summary }: ClosedRoomProps): JSX.Element {
  const [open, setOpen] = useState(true);

  const show = useCallback(() => setOpen(true), []);

  const hide = useCallback(() => setOpen(false), []);

  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center text-sm">
      <p className="text-muted-foreground">The host closed this Room.</p>

      <Button variant="outline" onClick={show}>
        Session summary
      </Button>

      {open ? <SessionSummaryModal summary={summary} onClose={hide} /> : null}
    </div>
  );
}
