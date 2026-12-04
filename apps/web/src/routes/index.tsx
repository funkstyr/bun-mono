import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import { ProjectsGrid } from "@projects/game-shell/projects-grid";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/")({
  component: HomeComponent,
});

function HomeComponent() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-6 pb-16 sm:pt-10">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3 sm:mb-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Pick something to <span className="text-primary">play</span>
          </h1>

          <p className="text-muted-foreground mt-1 text-sm">
            Games and tools you can play solo, or with friends in a Room.
          </p>
        </div>

        <ApiStatus />
      </header>

      <ProjectsGrid showWatchMode={import.meta.env.DEV} />
    </div>
  );
}

function ApiStatus() {
  const healthCheck = useQuery(orpc.healthCheck.queryOptions());

  const label = healthCheck.isLoading
    ? "Checking server…"
    : healthCheck.data
      ? "Server connected"
      : "Server unreachable";

  const dot = healthCheck.isLoading
    ? "bg-muted-foreground animate-pulse"
    : healthCheck.data
      ? "bg-emerald-500"
      : "bg-destructive";

  return (
    <output className="text-muted-foreground bg-muted inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs">
      <span aria-hidden className={`size-2 rounded-full ${dot}`} />
      {label}
    </output>
  );
}
