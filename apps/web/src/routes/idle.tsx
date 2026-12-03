import { createFileRoute } from "@tanstack/react-router";

import { IdlePage } from "@projects/game-shell/idle-page";

export const Route = createFileRoute("/idle")({
  component: IdlePage,
});
