import { useCallback } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type } from "arktype";

import { newGuestRoomSlug } from "@projects/tic-tac-toe/room-endpoint";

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

export type QuickMatch = { start: () => void; isPending: boolean };

// One click to a game: join the Room that has waited longest, or, when no
// one is waiting (or the Lobby can't be read), open a public Room so the
// next guest looking finds this one.
export function useQuickMatch(roomHost: string, kind: LobbyKind): QuickMatch {
  const navigate = useNavigate();

  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: () => readQuickMatch(roomHost, kind),
    onSettled: (slug) => {
      // Joining fills a Room and opening one adds a Room: either way the
      // Open games list is out of date.
      void queryClient.invalidateQueries({ queryKey: lobbyQueryKey(roomHost) });

      const found = slug !== undefined && slug !== null;
      const params = { slug: found ? slug : newGuestRoomSlug() };
      const search = found ? {} : { visibility: "public" as const };

      if (kind === "royalty") {
        void navigate({ to: "/royalty/m/$slug", params, search });

        return;
      }

      void navigate({ to: "/tic-tac-toe/m/$slug", params, search });
    },
  });

  const { mutate } = mutation;

  const start = useCallback(() => mutate(), [mutate]);

  return { start, isPending: mutation.isPending };
}
