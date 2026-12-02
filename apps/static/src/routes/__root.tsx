import { useEffect } from "react";
import { Outlet, createRootRoute } from "@tanstack/react-router";

import { ThemeProvider } from "@bun-mono/core-ui/theme-provider";
import { Toaster } from "@bun-mono/core-ui/toaster";
import { startUiAgent } from "@bun-mono/core-ui/ui-agent";

import Header from "../components/header";
import PwaUpdate from "../components/pwa-update";

export const Route = createRootRoute({
  component: RootComponent,
});

function RootComponent() {
  useEffect(() => startUiAgent({ exposeOnWindow: import.meta.env.DEV }), []);

  return (
    <ThemeProvider>
      <div className="grid h-svh grid-rows-[auto_1fr]">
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
