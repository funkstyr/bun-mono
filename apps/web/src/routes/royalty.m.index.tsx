import { useCallback } from "react";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";

import { Button } from "@projects/core-ui/button";
import { toast } from "@projects/core-ui/toast";
import { newGuestRoomSlug } from "@projects/room-client/room-endpoint";
import { usesGuestRooms } from "@/components/rooms/room-endpoint";
import { getUser } from "@/functions/get-user";
import { orpc } from "@/utils/orpc";

// Opening a Room on the Bun server creates its row, which needs a session;
// watching one does not. Guest Rooms (VITE_ROOM_HOST) need neither.
export const Route = createFileRoute("/royalty/m/")({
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
        await navigate({ to: "/royalty/m/$slug", params: { slug } });
      },
      onError: (err) => {
        toast.error(err.message || "Failed to open a Royalty Room");
      },
    }),
  );

  const handleOpen = useCallback(() => {
    if (usesGuestRooms) {
      void navigate({ to: "/royalty/m/$slug", params: { slug: newGuestRoomSlug() } });

      return;
    }

    create.mutate({ kind: "royalty" });
  }, [create, navigate]);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">Royalty — Rooms</h1>
      <p className="text-muted-foreground text-sm">
        Open a Room, take a seat and share its link. Friends take the other Seats; bots play any
        that are empty. Deal when everyone&apos;s sitting.
      </p>
      <Button disabled={create.isPending} onClick={handleOpen}>
        Open a Royalty Room
      </Button>
    </div>
  );
}
