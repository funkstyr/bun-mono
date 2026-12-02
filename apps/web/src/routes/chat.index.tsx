import { useCallback, useMemo, useState } from "react";
import { isDefinedError } from "@orpc/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";

import { Button } from "@bun-mono/core-ui/button";
import { Card, CardContent } from "@bun-mono/core-ui/card";
import { toast } from "@bun-mono/core-ui/toast";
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
        <p className="text-muted-foreground text-sm">
          You haven&apos;t joined any rooms yet — create one to get started.
        </p>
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
      <Card>
        <CardContent className="flex items-center justify-between">
          <Link to="/chat/r/$slug" params={params} className="font-medium">
            {room.name ?? `Room ${room.slug.slice(0, 6)}`}
          </Link>

          <span className="text-muted-foreground text-sm">
            {room.memberCount} member{room.memberCount === 1 ? "" : "s"}
          </span>
        </CardContent>
      </Card>
    </li>
  );
}
