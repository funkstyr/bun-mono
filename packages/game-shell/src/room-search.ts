import type { AnySchema } from "@tanstack/react-router";
import { type } from "arktype";

const roomSearchSchema = type({ "visibility?": "'public' | undefined" });

// A Room page's search. `?visibility=public` is set only by the guest
// opening a public Room; the rooms-worker ignores it once the Room exists,
// so a shared link carrying it changes nothing.
export type RoomSearch = { visibility?: "public" };

// Takes the raw search TanStack Router parsed from the URL.
export function validateRoomSearch(search: AnySchema): RoomSearch {
  const parsed = roomSearchSchema(search);

  return parsed instanceof type.errors || parsed.visibility === undefined
    ? {}
    : { visibility: parsed.visibility };
}
