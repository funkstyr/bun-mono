import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@projects/core-ui/collapsible";
import type { RoomVisibility } from "@projects/room-client/room-endpoint";

import { VisibilitySelector } from "./visibility-selector";

type RoomOptionsProps = {
  visibility: RoomVisibility;
  onVisibilityChange: (next: RoomVisibility) => void;
};

// Choices for whoever opens a Room, kept out of the Lobby's first screen:
// closed, and private, until changed.
export function RoomOptions({
  visibility,
  onVisibilityChange,
}: RoomOptionsProps): React.ReactElement {
  return (
    <Collapsible className="border-border w-full rounded-md border text-left">
      <CollapsibleTrigger className="min-h-11">Room options</CollapsibleTrigger>

      <CollapsiblePanel>
        <div className="flex flex-col items-start gap-2 px-3 pb-3">
          <VisibilitySelector value={visibility} onChange={onVisibilityChange} />

          <p className="text-muted-foreground text-xs">
            A private Room is reached only by its link. A public Room is listed in Open games.
          </p>
        </div>
      </CollapsiblePanel>
    </Collapsible>
  );
}
