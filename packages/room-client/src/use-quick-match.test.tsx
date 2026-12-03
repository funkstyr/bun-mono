import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useQuickMatch } from "./use-quick-match";
import type { QuickMatchRoom } from "./use-quick-match";

const HOST = "https://rooms.example";

type QuickReply = { room: { slug: string } | null } | { rooms: ReadonlyArray<never> } | string;

function quickAnswers(body: QuickReply, status = 200) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(body, { status }));

  vi.stubGlobal("fetch", fetch);

  return fetch;
}

function withQueryClient({ children }: { children: React.ReactNode }): React.ReactElement {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
}

// Starts a Quick match and returns the Room it lands on.
async function landOn(kind: "royalty" | "tictactoe"): Promise<QuickMatchRoom> {
  const goToRoom = vi.fn<(room: QuickMatchRoom) => void>();

  const { result } = renderHook(() => useQuickMatch(HOST, kind, goToRoom), {
    wrapper: withQueryClient,
  });

  act(() => result.current.start());

  await waitFor(() => expect(goToRoom).toHaveBeenCalledOnce());

  const [room] = goToRoom.mock.calls[0] ?? [];

  if (room === undefined) {
    throw new Error("no Room");
  }

  return room;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("useQuickMatch", () => {
  it("asks the Lobby for a Room of its kind", async () => {
    const fetch = quickAnswers({ room: { slug: "roy1" } });

    await landOn("royalty");

    expect(fetch).toHaveBeenCalledWith(new URL(`${HOST}/lobby/quick?kind=royalty`));
  });

  it("goes to the Room the Lobby picked", async () => {
    quickAnswers({ room: { slug: "roy1" } });

    expect(await landOn("royalty")).toEqual({ slug: "roy1", search: {} });
  });

  it("opens a public Room when no Room is waiting", async () => {
    quickAnswers({ room: null });

    const room = await landOn("royalty");

    expect(room.slug).toMatch(/^[A-Za-z0-9]{10}$/);
    expect(room.search).toEqual({ visibility: "public" });
  });

  it("opens a public Room when the Lobby can't be read", async () => {
    quickAnswers("Forbidden origin", 403);

    const room = await landOn("tictactoe");

    expect(room.slug).toMatch(/^[A-Za-z0-9]{10}$/);
    expect(room.search).toEqual({ visibility: "public" });
  });

  it("opens a public Room when the Lobby's answer is malformed", async () => {
    quickAnswers({ rooms: [] });

    expect((await landOn("tictactoe")).search).toEqual({ visibility: "public" });
  });
});
