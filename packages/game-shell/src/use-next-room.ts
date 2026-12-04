import { useCallback, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import { toast } from "@projects/core-ui/toast";
import { lobbyQueryKey } from "@projects/room-client/use-open-games";
import type { RoyaltySocketExtras } from "@projects/royalty/use-royalty-socket";

import { ROOM_ROUTE } from "./game-routes";
import type { RoomBackend } from "./room-backend";

type RoomEvent = Parameters<NonNullable<RoyaltySocketExtras["onEvent"]>>[0];

export type NextRoom = {
  // The host: open a Royalty Room, then point the closed Room at it with
  // `sendPlayAgain`. They go there once the Room confirms (`room.next`).
  playAgain: (sendPlayAgain: (nextSlug: string) => void) => void;
  // From the click until the Room confirms or refuses: Play again waits.
  isPending: boolean;
  // Anyone: go to the Room the host opened.
  joinNextRoom: (slug: string) => void;
  // Fed every event on the closed Room's socket.
  onEvent: (event: RoomEvent) => void;
};

// Why a Room refuses Play again; any other rejection (a chat message into the
// closed Room, say) leaves it on its way.
const PLAY_AGAIN_REJECTIONS: ReadonlySet<string> = new Set([
  "not_host",
  "room_not_closed",
  "next_room_set",
  "invalid_next_room",
  "next_room_unavailable",
  "rate_limit_game_action",
]);

// Play again from a closed Royalty Room, on either backend: opening a Room
// is a create call on the Bun server and a fresh slug on the rooms-worker
// (whose closed Room founds it for the host).
export function useNextRoom(backend: RoomBackend): NextRoom {
  const navigate = useNavigate();

  const queryClient = useQueryClient();

  // The next Room this client asked for, so only its own Play again moves it.
  // A ref, set before the intent goes out, so a quick `room.next` finds it.
  const requested = useRef<string | null>(null);

  // Whether it is waiting for the Room to take or refuse it (for the button).
  const [waiting, setWaiting] = useState(false);

  const joinNextRoom = useCallback(
    (slug: string) => {
      void navigate({ to: ROOM_ROUTE.royalty, params: { slug } });
    },
    [navigate],
  );

  const onEvent = useCallback(
    (event: RoomEvent) => {
      if (event.kind === "room.next" && event.payload.slug === requested.current) {
        joinNextRoom(event.payload.slug);
      }

      // Refused (its toast says why): the host may try again.
      const refused =
        event.kind === "room.intent_rejected" && PLAY_AGAIN_REJECTIONS.has(event.payload.reason);

      if (refused && requested.current !== null) {
        requested.current = null;
        setWaiting(false);
      }
    },
    [joinNextRoom],
  );

  const { mutate, isPending } = useMutation({
    mutationFn: async (sendPlayAgain: (nextSlug: string) => void) => {
      const slug = await backend.openRoom("royalty");

      requested.current = slug;
      setWaiting(true);
      sendPlayAgain(slug);
    },
    // A public next Room joins Open games once it is founded.
    onSuccess: () => {
      if (backend.lobby !== undefined) {
        void queryClient.invalidateQueries({ queryKey: lobbyQueryKey(backend.lobby.roomHost) });
      }
    },
    onError: (error) => {
      toast.error(error.message || "Couldn't open the next game.");
    },
  });

  const playAgain = useCallback(
    (sendPlayAgain: (nextSlug: string) => void) => {
      if (!isPending && requested.current === null) {
        mutate(sendPlayAgain);
      }
    },
    [isPending, mutate],
  );

  return { playAgain, isPending: isPending || waiting, joinNextRoom, onEvent };
}
