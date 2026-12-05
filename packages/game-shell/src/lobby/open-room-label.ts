import type { RoomVisibility } from "@projects/room-client/room-endpoint";

// The Lobby's Open a Room button says which Room it opens, so the label always
// matches the Visibility picked in Room options.
export function openRoomLabel(visibility: RoomVisibility): string {
  return `Open a ${visibility} Room`;
}
