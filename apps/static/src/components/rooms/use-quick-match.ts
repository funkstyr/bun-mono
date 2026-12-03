import { useCallback } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type } from "arktype";

import { newGuestRoomSlug } from "@projects/tic-tac-toe/room-endpoint";

import { lobbyQueryKey } from "./use-open-games";

const quickMatchResponse = type({
  room: type({ slug: "string" }).or("null"),
});

// The slug of the public Room that has waited longest, or null if none is.
async function readQuickMatch(roomHost: string): Promise<string | null> {
  const response = await fetch(new URL("/lobby/quick?kind=tictactoe", roomHost));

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
export function useQuickMatch(roomHost: string): QuickMatch {
  const navigate = useNavigate();

  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: () => readQuickMatch(roomHost),
    onSettled: (slug) => {
      // Joining fills a Room and opening one adds a Room: either way the
      // Open games list is out of date.
      void queryClient.invalidateQueries({ queryKey: lobbyQueryKey(roomHost) });

      if (slug !== undefined && slug !== null) {
        void navigate({ to: "/tic-tac-toe/m/$slug", params: { slug } });

        return;
      }

      void navigate({
        to: "/tic-tac-toe/m/$slug",
        params: { slug: newGuestRoomSlug() },
        search: { visibility: "public" },
      });
    },
  });

  const { mutate } = mutation;

  const start = useCallback(() => mutate(), [mutate]);

  return { start, isPending: mutation.isPending };
}
