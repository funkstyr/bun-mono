import { createFileRoute } from "@tanstack/react-router";

import { RoyaltyApp } from "@projects/royalty/royalty-app";

export const Route = createFileRoute("/royalty/")({
  component: RouteComponent,
});

function RouteComponent() {
  return <RoyaltyApp />;
}
