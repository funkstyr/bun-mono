import { useEffect } from "react";

import { ThemeProvider } from "@projects/core-ui/theme-provider";
import { Toaster } from "@projects/core-ui/toaster";
import { startUiAgent } from "@projects/core-ui/ui-agent";

type AppShellProps = {
  header: React.ReactNode;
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
// the agent bridge that lets ui-sdk agents operate the page.
export function AppShell({
  header,
  children,
  extras,
  fixedHeight = false,
  exposeAgentOnWindow,
}: AppShellProps): React.ReactElement {
  useEffect(() => startUiAgent({ exposeOnWindow: exposeAgentOnWindow }), [exposeAgentOnWindow]);

  return (
    <ThemeProvider>
      <div className={fixedHeight ? FIXED_GRID : PAGE_GRID}>
        {header}

        <main id="main-content" tabIndex={-1} className="outline-none" data-page-transition>
          {children}
        </main>
      </div>

      <Toaster />

      {extras}
    </ThemeProvider>
  );
}
