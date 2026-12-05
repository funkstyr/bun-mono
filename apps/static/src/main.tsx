import "./index.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider, createRouter } from "@tanstack/react-router";

import { routeViewTransition } from "@projects/core-ui/view-transition";

import { routeTree } from "./routeTree.gen";

const router = createRouter({
  routeTree,
  // Vite's base (`/projects/` on Pages, `/` on a Preview), set in vite.config.ts.
  basepath: import.meta.env.BASE_URL,
  scrollRestoration: true,
  // Page changes run as `route` view transitions (none under reduced motion).
  defaultViewTransition: routeViewTransition,
  defaultPreloadStaleTime: 0,
  defaultNotFoundComponent: () => <div>Not Found</div>,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

// Server state from the rooms-worker (the Lobby); everything else on this
// site is local.
const queryClient = new QueryClient();

const container = document.getElementById("app");

if (!container) {
  throw new Error("missing #app root");
}

createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
