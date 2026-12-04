import type { JSX } from "react";

import { cn } from "@projects/core-ui/utils";

import type { RoomConnection } from "./use-room-socket";

const CONNECTION_LABEL: Record<RoomConnection, string> = {
  connecting: "Connecting…",
  open: "Live",
  closed: "Reconnecting…",
  unavailable: "Unavailable",
};

type ConnectionBadgeProps = { connection: RoomConnection; className?: string };

// How the Room's socket is doing, in a word. An `<output>`, so screen
// readers and agents read it as live status.
export function ConnectionBadge({ connection, className }: ConnectionBadgeProps): JSX.Element {
  return (
    <output className={cn("text-muted-foreground text-xs", className)}>
      {CONNECTION_LABEL[connection]}
    </output>
  );
}
