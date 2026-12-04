import { Outlet, createRootRoute } from "@tanstack/react-router";

import { AppShell } from "@projects/game-shell/app-shell";
import { NavHeader } from "@projects/game-shell/nav-header";

import PwaUpdate from "../components/pwa-update";

const HOME = { to: "/", label: "Projects" } as const;

const LINKS = [
  { to: "/tic-tac-toe", label: "Tic-tac-toe" },
  { to: "/royalty", label: "Royalty" },
  { to: "/timer", label: "Workouts" },
  { to: "/idle", label: "Idle" },
] as const;

const HEADER = <NavHeader home={HOME} links={LINKS} />;

const EXTRAS = <PwaUpdate />;

export const Route = createRootRoute({
  component: RootComponent,
});

function RootComponent() {
  return (
    <AppShell header={HEADER} extras={EXTRAS} exposeAgentOnWindow={import.meta.env.DEV}>
      <Outlet />
    </AppShell>
  );
}
