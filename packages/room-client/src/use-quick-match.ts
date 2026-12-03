import { useCallback } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type } from "arktype";

import { newGuestRoomSlug } from "./room-endpoint";
import { lobbyQueryKey } from "./use-open-games";
import type { LobbyKind } from "./use-open-games";

const quickMatchResponse = type({
  room: type({ slug: "string" }).or("null"),
});

// The slug of the public Room that has waited longest (for Royalty, among
// tables with a free Seat), or null if none is.
async function readQuickMatch(roomHost: string, kind: LobbyKind): Promise<string | null> {
  const response = await fetch(new URL(`/lobby/quick?kind=${kind}`, roomHost));

  if (!response.ok) {
    throw new Error(`lobby_quick_${response.status}`);
  }

  const parsed = quickMatchResponse(await response.json());

  if (parsed instanceof type.errors) {
    throw new Error("lobby_quick_bad_response");
  }

  return parsed.room?.slug ?? null;
}

// Where a Quick match lands: an existing Room, or a fresh one the guest
// opens as public (so its Room page asks the rooms-worker to list it).
export type QuickMatchRoom = { slug: string; search: { visibility?: "public" } };

export type QuickMatch = { start: () => void; isPending: boolean };

// One click to a game: join the Room that has waited longest, or, when no
// one is waiting (or the Lobby can't be read), open a public Room so the
// next guest looking finds this one. The app navigates in `goToRoom`, since
// only it knows its routes.
export function useQuickMatch(
  roomHost: string,
  kind: LobbyKind,
  goToRoom: (room: QuickMatchRoom) => void,
): QuickMatch {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: () => readQuickMatch(roomHost, kind),
    onSettled: (slug) => {
      // Joining fills a Room and opening one adds a Room: either way the
      // Open games list is out of date.
      void queryClient.invalidateQueries({ queryKey: lobbyQueryKey(roomHost) });

      const found = slug !== undefined && slug !== null;

      goToRoom(
        found
          ? { slug, search: {} }
          : { slug: newGuestRoomSlug(), search: { visibility: "public" } },
      );
    },
  });

  const { mutate } = mutation;

  const start = useCallback(() => mutate(), [mutate]);

  return { start, isPending: mutation.isPending };
}
