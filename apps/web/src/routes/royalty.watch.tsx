import { createFileRoute } from "@tanstack/react-router";

import { RoyaltyWatch } from "@projects/royalty/royalty-watch";

export const Route = createFileRoute("/royalty/watch")({
  component: RouteComponent,
});

function RouteComponent() {
  return <RoyaltyWatch />;
}
