import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useQuickMatch } from "./use-quick-match";

const HOST = "https://rooms.example";

type QuickReply = { room: { slug: string } | null } | string;

function quickAnswers(body: QuickReply, status = 200): void {
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async () => Response.json(body, { status })),
  );
}

function QuickMatchButton({ kind }: { kind: "royalty" | "tictactoe" }): React.ReactElement {
  const quickMatch = useQuickMatch(HOST, kind);

  return (
    <button type="button" onClick={quickMatch.start}>
      Quick match
    </button>
  );
}

// A router with just the Room pages, starting on a page with the button.
function renderQuickMatch(kind: "royalty" | "tictactoe") {
  const root = createRootRoute();

  const home = createRoute({
    getParentRoute: () => root,
    path: "/",
    component: () => <QuickMatchButton kind={kind} />,
  });

  const room = (path: string) =>
    createRoute({ getParentRoute: () => root, path, component: () => null });

  const router = createRouter({
    routeTree: root.addChildren([home, room("/royalty/m/$slug"), room("/tic-tac-toe/m/$slug")]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });

  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  return router;
}

async function arriveAt(kind: "royalty" | "tictactoe") {
  const router = renderQuickMatch(kind);

  fireEvent.click(await screen.findByRole("button", { name: "Quick match" }));

  await waitFor(() => expect(router.state.location.pathname).not.toBe("/"));

  return router.state.location;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("useQuickMatch", () => {
  it("takes a guest to the Royalty table the Lobby picked", async () => {
    quickAnswers({ room: { slug: "roy1" } });

    const location = await arriveAt("royalty");

    expect(location.pathname).toBe("/royalty/m/roy1");
    expect(location.search).toEqual({});
  });

  it("opens a public Royalty Room when no table has a free Seat", async () => {
    quickAnswers({ room: null });

    const location = await arriveAt("royalty");

    expect(location.pathname).toMatch(/^\/royalty\/m\/[A-Za-z0-9]+$/);
    expect(location.search).toEqual({ visibility: "public" });
  });

  it("takes a guest to the tic-tac-toe Room the Lobby picked", async () => {
    quickAnswers({ room: { slug: "ttt1" } });

    const location = await arriveAt("tictactoe");

    expect(location.pathname).toBe("/tic-tac-toe/m/ttt1");
  });

  it("opens a public Room when the Lobby can't be read", async () => {
    quickAnswers("Forbidden origin", 403);

    const location = await arriveAt("tictactoe");

    expect(location.pathname).toMatch(/^\/tic-tac-toe\/m\/[A-Za-z0-9]+$/);
    expect(location.search).toEqual({ visibility: "public" });
  });
});
