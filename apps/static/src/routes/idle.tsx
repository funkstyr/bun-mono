import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";

import { Skeleton } from "@bun-mono/core-ui/skeleton";
import { useIsClient } from "@bun-mono/core-ui/use-is-client";
import { IdleRpgApp } from "@bun-mono/idle-rpg/idle-rpg-app";

export const Route = createFileRoute("/idle")({
  component: RouteComponent,
});

function RouteComponent() {
  // The Save lives in localStorage, so the game only renders on the client.
  const isClient = useIsClient();

  useEffect(() => {
    document.title = "Idle RPG — bun-mono";
  }, []);

  if (!isClient) {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-6">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return <IdleRpgApp />;
}
