import { useEffect, useMemo } from "react";

import { SiteNavProvider } from "@projects/core-ui/game-header";
import type { SiteNav } from "@projects/core-ui/game-header";
import { ThemeProvider } from "@projects/core-ui/theme-provider";
import { ThemeToggle } from "@projects/core-ui/theme-toggle";
import { Toaster } from "@projects/core-ui/toaster";
import { startUiAgent } from "@projects/core-ui/ui-agent";

import { NavHeader } from "./nav-header";
import type { NavHeaderProps } from "./nav-header";
import { NavMenu } from "./nav-menu";

type AppShellProps = {
  // The site header: home, sections, and the app's own controls after the theme toggle.
  nav: NavHeaderProps;
  // The page (the router's `<Outlet />`).
  children: React.ReactNode;
  // After the toaster: a PWA update prompt, devtools, the document's scripts.
  extras?: React.ReactNode;
  // Pin the layout to the viewport, so a page (a chat) scrolls inside
  // itself; otherwise the page grows the document.
  fixedHeight?: boolean;
  // Put the ui-sdk agent on `window` (dev builds only).
  exposeAgentOnWindow: boolean;
};

const PAGE_GRID = "grid min-h-svh grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr]";
const FIXED_GRID = "grid h-svh grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr]";

// Everything around an app's pages: theme, header over main, toasts, and
// the agent bridge that lets ui-sdk agents operate the page. A game page's
// header (core-ui's GameHeader) gets the site's sections menu and theme
// toggle, so on a phone it can stand in for the site header.
export function AppShell({
  nav,
  children,
  extras,
  fixedHeight = false,
  exposeAgentOnWindow,
}: AppShellProps): React.ReactElement {
  useEffect(() => startUiAgent({ exposeOnWindow: exposeAgentOnWindow }), [exposeAgentOnWindow]);

  const { home, links } = nav;

  // The game header's copy of the way around the site: no app controls (a user menu) to keep
  // one phone-wide bar, and home joins the sections since the bar has no room for its link.
  const siteNav = useMemo<SiteNav>(
    () => ({ leading: <NavMenu home={home} links={links} />, trailing: <ThemeToggle /> }),
    [home, links],
  );

  return (
    <ThemeProvider>
      <a
        href="#main-content"
        className="focus:bg-background focus:text-foreground focus:outline-ring sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:px-3 focus:py-2 focus:shadow focus:outline-2"
      >
        Skip to main content
      </a>

      <div className={fixedHeight ? FIXED_GRID : PAGE_GRID}>
        <NavHeader {...nav} />

        {/* Row 2 even while a phone game page hides the site header (styles.css). */}
        <main
          id="main-content"
          tabIndex={-1}
          className="row-start-2 outline-none"
          data-page-transition
        >
          <SiteNavProvider value={siteNav}>{children}</SiteNavProvider>
        </main>
      </div>

      <Toaster />

      {extras}
    </ThemeProvider>
  );
}
