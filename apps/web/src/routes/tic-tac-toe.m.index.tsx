import { useCallback } from "react";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";

import { Button } from "@projects/core-ui/button";
import { toast } from "@projects/core-ui/toast";
import { newGuestRoomSlug } from "@projects/tic-tac-toe/room-endpoint";
import { usesGuestRooms } from "@/components/tic-tac-toe/room-endpoint";
import { getUser } from "@/functions/get-user";
import { orpc } from "@/utils/orpc";

// Opening a Room on the Bun server creates its row, which needs a session.
// Guest Rooms (VITE_ROOM_HOST, the Cloudflare rooms-worker) need neither.
export const Route = createFileRoute("/tic-tac-toe/m/")({
  component: RouteComponent,
  beforeLoad: async () => {
    if (usesGuestRooms) {
      return;
    }

    const session = await getUser();

    if (!session) {
      redirect({ to: "/login", throw: true });
    }
  },
});

function RouteComponent(): React.ReactElement {
  const navigate = useNavigate();

  const create = useMutation(
    orpc.room.create.mutationOptions({
      onSuccess: async ({ slug }) => {
        await navigate({ to: "/tic-tac-toe/m/$slug", params: { slug } });
      },
      onError: (err) => {
        toast.error(err.message || "Failed to open a tic-tac-toe Room");
      },
    }),
  );

  const handleOpen = useCallback(() => {
    if (usesGuestRooms) {
      void navigate({ to: "/tic-tac-toe/m/$slug", params: { slug: newGuestRoomSlug() } });

      return;
    }

    create.mutate({ kind: "tictactoe" });
  }, [create, navigate]);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">Tic-tac-toe — play a friend</h1>

      <p className="text-muted-foreground text-sm">
        Open a Room and you play X. Share its link: the first other player to move on O&apos;s turn
        plays O.
      </p>

      <Button disabled={create.isPending} onClick={handleOpen}>
        Open a Room
      </Button>
    </div>
  );
}
