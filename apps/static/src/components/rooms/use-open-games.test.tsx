import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useOpenGames } from "./use-open-games";

const HOST = "https://rooms.example";

function withQueryClient({ children }: { children: React.ReactNode }): React.ReactElement {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

type LobbyReply = { rooms: ReadonlyArray<Record<string, string | number>> } | string;

function lobbyAnswers(body: LobbyReply, status = 200) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(body, { status }));

  vi.stubGlobal("fetch", fetch);

  return fetch;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("useOpenGames", () => {
  it("reads one kind's Lobby, with a Royalty table's seat fill", async () => {
    const fetch = lobbyAnswers({
      rooms: [{ slug: "roy1", kind: "royalty", waitingSince: 1000, humanSeats: 3, queued: 2 }],
    });

    const { result } = renderHook(() => useOpenGames(HOST, "royalty"), {
      wrapper: withQueryClient,
    });

    await waitFor(() => expect(result.current.status).toBe("ready"));

    expect(result.current.rooms).toEqual([
      { slug: "roy1", kind: "royalty", waitingSince: 1000, humanSeats: 3, queued: 2 },
    ]);
    expect(fetch).toHaveBeenCalledWith(new URL(`${HOST}/lobby?kind=royalty`), expect.anything());
  });

  it("reads a tic-tac-toe Room, which carries no seat fill", async () => {
    lobbyAnswers({ rooms: [{ slug: "ttt1", kind: "tictactoe", waitingSince: 1000 }] });

    const { result } = renderHook(() => useOpenGames(HOST, "tictactoe"), {
      wrapper: withQueryClient,
    });

    await waitFor(() => expect(result.current.status).toBe("ready"));

    expect(result.current.rooms).toEqual([{ slug: "ttt1", kind: "tictactoe", waitingSince: 1000 }]);
  });

  it("is an error, with no rooms, when the Lobby answers in a shape it doesn't know", async () => {
    lobbyAnswers({ rooms: [{ slug: "roy1" }] });

    const { result } = renderHook(() => useOpenGames(HOST, "royalty"), {
      wrapper: withQueryClient,
    });

    await waitFor(() => expect(result.current.status).toBe("error"));

    expect(result.current.rooms).toEqual([]);
  });

  it("is an error when the Lobby refuses", async () => {
    lobbyAnswers("Forbidden origin", 403);

    const { result } = renderHook(() => useOpenGames(HOST, "royalty"), {
      wrapper: withQueryClient,
    });

    await waitFor(() => expect(result.current.status).toBe("error"));
  });
});
