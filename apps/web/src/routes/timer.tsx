import { createFileRoute } from "@tanstack/react-router";

import { TimerPage } from "@projects/game-shell/timer-page";
import { validateTimerSearch } from "@projects/game-shell/timer-search";

export const Route = createFileRoute("/timer")({
  component: RouteComponent,
  validateSearch: validateTimerSearch,
});

function RouteComponent(): React.ReactElement {
  return <TimerPage search={Route.useSearch()} />;
}
