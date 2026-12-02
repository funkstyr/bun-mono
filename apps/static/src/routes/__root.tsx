import { useEffect } from "react";
import { Outlet, createRootRoute } from "@tanstack/react-router";

import { ThemeProvider } from "@projects/core-ui/theme-provider";
import { Toaster } from "@projects/core-ui/toaster";
import { startUiAgent } from "@projects/core-ui/ui-agent";

import Header from "../components/header";
import PwaUpdate from "../components/pwa-update";

export const Route = createRootRoute({
  component: RootComponent,
});

function RootComponent() {
  useEffect(() => startUiAgent({ exposeOnWindow: import.meta.env.DEV }), []);

  return (
    <ThemeProvider>
      <div className="grid min-h-svh grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr]">
        <Header />
        <main id="main-content" tabIndex={-1} className="outline-none">
          <Outlet />
        </main>
      </div>
      <Toaster />
      <PwaUpdate />
    </ThemeProvider>
  );
}
