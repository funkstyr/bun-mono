import type { QueryClient } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";

import { AppShell } from "@projects/game-shell/app-shell";
import { NavHeader } from "@projects/game-shell/nav-header";
import type { orpc } from "@/utils/orpc";

import appCss from "../index.css?url";
import UserMenu from "../components/user-menu";

export type RouterAppContext = {
  orpc: typeof orpc;
  queryClient: QueryClient;
};

const themeInitScript = `(function(){try{var t=localStorage.getItem('theme');if(!t||t==='system'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}document.documentElement.classList.add(t);document.documentElement.style.colorScheme=t;}catch(e){}})();`;

export const Route = createRootRouteWithContext<RouterAppContext>()({
  head: () => ({
    meta: [
      {
        charSet: "utf8",
      },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
      {
        title: "Projects",
      },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      // Root-relative, like apps/static's, so deep routes find them (#169).
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "apple-touch-icon", href: "/pwa-icon.svg" },
      { rel: "mask-icon", href: "/pwa-icon.svg", color: "#0a0a0a" },
    ],
    scripts: [
      {
        children: themeInitScript,
      },
    ],
  }),

  component: RootDocument,
});

const HOME = { to: "/", label: "Home" } as const;

const LINKS = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/ai", label: "AI Chat" },
  { to: "/chat", label: "Chat" },
  { to: "/timer", label: "Workouts" },
  { to: "/idle", label: "Idle" },
  { to: "/tic-tac-toe", label: "Tic-tac-toe" },
  { to: "/royalty", label: "Royalty" },
] as const;

const USER_MENU = <UserMenu />;

const HEADER = <NavHeader home={HOME} links={LINKS} trailing={USER_MENU} />;

function RootDocument() {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <AppShell
          header={HEADER}
          extras={
            <>
              <TanStackRouterDevtools position="bottom-left" />

              <ReactQueryDevtools position="bottom" buttonPosition="bottom-right" />

              <Scripts />
            </>
          }
          fixedHeight
          exposeAgentOnWindow={import.meta.env.DEV}
        >
          <Outlet />
        </AppShell>
      </body>
    </html>
  );
}
