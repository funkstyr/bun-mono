import { useCallback } from "react";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";

import { Button } from "@projects/core-ui/button";
import { toast } from "@projects/core-ui/toast";
import { getUser } from "@/functions/get-user";
import { orpc } from "@/utils/orpc";

// Opening a Room creates it, which needs a session; watching one does not.
export const Route = createFileRoute("/royalty/m/")({
  component: RouteComponent,
  beforeLoad: async () => {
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
    create.mutate({ kind: "royalty" });
  }, [create]);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">Royalty — Rooms</h1>
      <p className="text-muted-foreground text-sm">
        Open a Room and four bots start playing at once. Share its link so others can watch.
      </p>
      <Button disabled={create.isPending} onClick={handleOpen}>
        Open a Royalty Room
      </Button>
    </div>
  );
}
