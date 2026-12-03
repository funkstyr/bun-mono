import { useCallback } from "react";

import { SegmentedControl, SegmentedControlItem } from "@projects/core-ui/segmented-control";
import type { RoomVisibility } from "@projects/tic-tac-toe/room-endpoint";

const isRoomVisibility = (value: string): value is RoomVisibility =>
  value === "public" || value === "private";

type VisibilitySelectorProps = {
  value: RoomVisibility;
  onChange: (next: RoomVisibility) => void;
};

// Private Rooms are reached only by their link; public ones are listed in
// Open games while someone can still join them.
export function VisibilitySelector({
  value,
  onChange,
}: VisibilitySelectorProps): React.ReactElement {
  const onValueChange = useCallback(
    (next: string | null) => {
      if (next !== null && isRoomVisibility(next)) {
        onChange(next);
      }
    },
    [onChange],
  );

  return (
    <SegmentedControl aria-label="Room visibility" value={value} onValueChange={onValueChange}>
      <SegmentedControlItem value="private">Private</SegmentedControlItem>
      <SegmentedControlItem value="public">Public</SegmentedControlItem>
    </SegmentedControl>
  );
}
