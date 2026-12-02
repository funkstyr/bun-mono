import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/tic-tac-toe")({
  component: RouteComponent,
});

function RouteComponent(): React.ReactElement {
  return <Outlet />;
}
