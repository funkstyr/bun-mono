import { useQuery } from "@tanstack/react-query";
import { type } from "arktype";

// TanStack Query pauses the interval while the tab is hidden and reads again
// when it is shown, so a background tab costs the Lobby nothing.
const POLL_MS = 5000;

// The games with a Lobby: their Open games lists and Quick match.
export type LobbyKind = "tictactoe" | "royalty";

// A Royalty table also says how full it is: human Seats and queued Players.
const lobbyResponse = type({
  rooms: type({
    slug: "string",
    kind: "string",
    waitingSince: "number",
    "humanSeats?": "number",
    "queued?": "number",
  }).array(),
});

// One listed Room. A Royalty table also says how full it is.
export type OpenGame = {
  slug: string;
  kind: string;
  waitingSince: number;
  humanSeats?: number;
  queued?: number;
};

// `fetchedAt` is when `rooms` was read, so waiting times are measured
// against the same moment the Lobby answered.
export type OpenGames = {
  status: "loading" | "ready" | "error";
  rooms: ReadonlyArray<OpenGame>;
  fetchedAt: number;
};

// Every read of one host's Lobby, so a Quick match can mark them stale.
export function lobbyQueryKey(roomHost: string): ReadonlyArray<string> {
  return ["lobby", roomHost];
}

async function readLobby(
  roomHost: string,
  kind: LobbyKind,
  signal: AbortSignal,
): Promise<ReadonlyArray<OpenGame>> {
  const response = await fetch(new URL(`/lobby?kind=${kind}`, roomHost), { signal });

  if (!response.ok) {
    throw new Error(`lobby_${response.status}`);
  }

  const parsed = lobbyResponse(await response.json());

  if (parsed instanceof type.errors) {
    throw new Error("lobby_bad_response");
  }

  return parsed.rooms;
}

// The public Rooms of one kind that someone can still join, read from the
// rooms-worker's Lobby every few seconds while this tab is visible.
export function useOpenGames(roomHost: string, kind: LobbyKind): OpenGames {
  const query = useQuery({
    queryKey: [...lobbyQueryKey(roomHost), kind],
    queryFn: ({ signal }) => readLobby(roomHost, kind, signal),
    refetchInterval: POLL_MS,
  });

  const status = query.isError ? "error" : query.isSuccess ? "ready" : "loading";

  return { status, rooms: query.data ?? [], fetchedAt: query.dataUpdatedAt };
}
