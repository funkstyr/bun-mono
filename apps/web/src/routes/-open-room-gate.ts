import { redirect } from "@tanstack/react-router";

import { usesGuestRooms } from "@/components/rooms/room-endpoint";
import { getUser } from "@/functions/get-user";

// Opening a Room on the Bun server creates its row, which needs a session;
// watching one does not. Guest Rooms (VITE_ROOM_HOST) need neither.
export async function requireSessionToOpenRooms(): Promise<void> {
  if (usesGuestRooms) {
    return;
  }

  const session = await getUser();

  if (!session) {
    redirect({ to: "/login", throw: true });
  }
}
