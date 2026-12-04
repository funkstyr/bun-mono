import { createFileRoute } from "@tanstack/react-router";

import { ProjectsGrid } from "@projects/game-shell/projects-grid";
import { useDocumentTitle } from "@projects/game-shell/use-document-title";

export const Route = createFileRoute("/")({
  component: RouteComponent,
});

function RouteComponent() {
  useDocumentTitle("Projects");

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-6 pb-16 sm:pt-8">
      <header className="mb-6 sm:mb-8">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Projects</h1>

        <p className="text-muted-foreground mt-1 text-sm">
          Small games and tools that run entirely in your browser.
        </p>
      </header>

      <ProjectsGrid showWatchMode={import.meta.env.DEV} />
    </div>
  );
}
