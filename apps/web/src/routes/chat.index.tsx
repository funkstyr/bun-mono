import { useCallback, useMemo, useState } from "react";
import { isDefinedError } from "@orpc/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { ChevronRightIcon, MessagesSquareIcon } from "lucide-react";

import { Button } from "@projects/core-ui/button";
import { Card, CardContent } from "@projects/core-ui/card";
import { toast } from "@projects/core-ui/toast";
import { CapDialog } from "@/components/chat/cap-dialog";
import type { CapErrorData } from "@/components/chat/cap-dialog";
import { getUser } from "@/functions/get-user";
import { orpc, queryClient } from "@/utils/orpc";

export const Route = createFileRoute("/chat/")({
  component: RouteComponent,
  // The Memberships list is per-user, so this index needs a session — `/chat/r/:slug` does not.
  beforeLoad: async () => {
    const session = await getUser();

    if (!session) {
      redirect({ to: "/login", throw: true });
    }
  },
});

function RouteComponent(): React.ReactElement {
  const navigate = useNavigate();
  const rooms = useQuery(orpc.room.list.queryOptions());

  const [capData, setCapData] = useState<CapErrorData | null>(null);

  const create = useMutation(
    orpc.room.create.mutationOptions({
      onSuccess: async ({ slug }) => {
        await queryClient.invalidateQueries({
          queryKey: orpc.room.list.queryOptions().queryKey,
        });
        await navigate({ to: "/chat/r/$slug", params: { slug } });
      },
      onError: (err) => {
        if (isDefinedError(err) && err.code === "MEMBERSHIP_CAP_EXCEEDED") {
          setCapData(err.data);

          return;
        }

        toast.error(err.message || "Failed to create a Room");
      },
    }),
  );

  const leave = useMutation(
    orpc.room.leave.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: orpc.room.list.queryOptions().queryKey,
        });
        setCapData(null);
      },
      onError: (err) => {
        toast.error(err.message || "Failed to leave the Room");
      },
    }),
  );

  const handleCreate = useCallback(() => {
    create.mutate({ kind: "chat" });
  }, [create]);

  const handleLeave = useCallback(
    (slug: string) => {
      leave.mutate({ slug });
    },
    [leave],
  );

  const handleCapOpenChange = useCallback((next: boolean) => {
    if (!next) {
      setCapData(null);
    }
  }, []);

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-8">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Chat</h1>

        <Button
          focusableWhenDisabled
          disabled={create.isPending}
          aria-busy={create.isPending}
          onClick={handleCreate}
        >
          Create Room
        </Button>
      </header>

      <ul className="space-y-2">
        {(rooms.data ?? []).map((r) => (
          <RoomRow key={r.slug} room={r} />
        ))}
      </ul>

      {rooms.data?.length === 0 && (
        <Card className="items-center gap-2 py-10 text-center">
          <span className="bg-primary/10 text-primary grid size-12 place-items-center rounded-full">
            <MessagesSquareIcon aria-hidden="true" className="size-6" />
          </span>

          <p className="text-sm font-medium">No rooms yet</p>

          <p className="text-muted-foreground max-w-xs text-sm">
            Create a Room, then share its link so others can join the conversation.
          </p>
        </Card>
      )}

      <CapDialog
        data={capData}
        onOpenChange={handleCapOpenChange}
        onLeave={handleLeave}
        leavingSlug={leave.isPending ? (leave.variables?.slug ?? null) : null}
      />
    </div>
  );
}

type RoomRowProps = {
  room: { slug: string; name: string | null; memberCount: number };
};

function RoomRow({ room }: RoomRowProps): React.ReactElement {
  const params = useMemo(() => ({ slug: room.slug }), [room.slug]);

  return (
    <li>
      <Card className="hover:ring-primary/40 relative transition-shadow">
        <CardContent className="flex items-center gap-3">
          <MessagesSquareIcon aria-hidden="true" className="text-primary size-4 shrink-0" />

          <Link
            to="/chat/r/$slug"
            params={params}
            className="flex-1 text-sm font-medium after:absolute after:inset-0"
          >
            {room.name ?? `Room ${room.slug.slice(0, 6)}`}
          </Link>

          <span className="text-muted-foreground text-xs">
            {room.memberCount} member{room.memberCount === 1 ? "" : "s"}
          </span>

          <ChevronRightIcon aria-hidden="true" className="text-muted-foreground size-4" />
        </CardContent>
      </Card>
    </li>
  );
}
