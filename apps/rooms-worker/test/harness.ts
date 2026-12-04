import { type } from "arktype";
import { createTestHarness } from "wrangler";
import type { TestHarness } from "wrangler";

// A production origin from wrangler.jsonc: the Worker refuses any other.
const ORIGIN = "https://funkstyr.me";

const WAIT_MS = 5000;
const POLL_MS = 20;

const message = type({ kind: "string", "payload?": "Record<string, unknown>" });

type Message = typeof message.infer;

const lobbyAnswer = type({
  rooms: type({
    slug: "string",
    kind: "string",
    waitingSince: "number",
    "humanSeats?": "number",
    "queued?": "number",
  }).array(),
});

type OpenRoom = (typeof lobbyAnswer.infer)["rooms"][number];

const quickAnswer = type({ room: type({ slug: "string" }).or("null") });

// The rooms-worker running in workerd (Miniflare), one per test file, so
// each file starts with an empty Lobby.
export function startWorker(): TestHarness {
  return createTestHarness({
    root: new URL("..", import.meta.url).pathname,
    workers: [{ configPath: "./wrangler.jsonc" }],
  });
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

// Polls until `read` returns something other than undefined.
export async function eventually<T>(
  read: () => Promise<T | undefined>,
  until: number = Date.now() + WAIT_MS,
): Promise<T> {
  const value = await read();

  if (value !== undefined) {
    return value;
  }

  if (Date.now() > until) {
    throw new Error("timed out waiting");
  }

  await pause(POLL_MS);

  return eventually(read, until);
}

async function openRooms(
  server: TestHarness,
  kind: "royalty" | "tictactoe",
): Promise<ReadonlyArray<OpenRoom>> {
  const response = await server.fetch(`/lobby?kind=${kind}`, { headers: { Origin: ORIGIN } });

  return lobbyAnswer.assert(await response.json()).rooms;
}

// The listing for `slug` once it satisfies `ready`, or a timeout.
export function listingOnceItIs(
  server: TestHarness,
  kind: "royalty" | "tictactoe",
  slug: string,
  ready: (room: OpenRoom | undefined) => boolean,
): Promise<OpenRoom | null> {
  return eventually(async () => {
    const room = (await openRooms(server, kind)).find((r) => r.slug === slug);

    return ready(room) ? (room ?? null) : undefined;
  });
}

export async function quickMatch(server: TestHarness, kind: "royalty"): Promise<string | null> {
  const response = await server.fetch(`/lobby/quick?kind=${kind}`, { headers: { Origin: ORIGIN } });

  return quickAnswer.assert(await response.json()).room?.slug ?? null;
}

type GuestOptions = {
  kind: "royalty" | "tictactoe";
  visibility?: "public";
  // Null connects without one, as a Spectator.
  secret?: string | null;
};

type Guest = {
  secret: string | null;
  // Intents these tests send carry text fields at most (a chat message).
  send: (kind: string, payload?: Readonly<Record<string, string>>) => void;
  latest: (kind: string, matches?: (payload: Message["payload"]) => boolean) => Promise<Message>;
  // Every message of `kind` received so far.
  all: (kind: string) => ReadonlyArray<Message>;
  // The close code once the Worker has closed the socket, waiting for it.
  closedBy: () => Promise<number>;
  close: () => void;
};

// A guest's WebSocket to a Room, as the browser opens it.
export async function connectGuest(
  server: TestHarness,
  slug: string,
  options: GuestOptions,
): Promise<Guest> {
  const secret = options.secret === undefined ? crypto.randomUUID() : options.secret;
  const visibility = options.visibility === undefined ? "" : `&visibility=${options.visibility}`;
  const guest = secret === null ? "" : `&guest=${secret}`;

  const response = await server.fetch(
    `/ws/room/${slug}?kind=${options.kind}${guest}${visibility}`,
    { headers: { Upgrade: "websocket", Origin: ORIGIN } },
  );

  const socket = response.webSocket;

  if (socket === null) {
    throw new Error(`no WebSocket (status ${response.status})`);
  }

  const received: Array<Message> = [];

  socket.addEventListener("message", (event) => {
    if (event.data instanceof ArrayBuffer || event.data instanceof Uint8Array) {
      return;
    }

    const parsed = message(JSON.parse(event.data));

    if (!(parsed instanceof type.errors)) {
      received.push(parsed);
    }
  });

  let closeCode: number | undefined;

  socket.addEventListener("close", (event) => {
    closeCode = event.code;
  });

  socket.accept();

  return {
    secret,
    send: (kind, payload = {}) => {
      socket.send(JSON.stringify({ kind, payload, intentId: crypto.randomUUID() }));
    },
    // The newest message of `kind` (whose payload `matches`), waiting for one.
    all: (kind) => received.filter((m) => m.kind === kind),
    latest: (kind, matches = () => true) =>
      eventually(async () => received.findLast((m) => m.kind === kind && matches(m.payload))),
    closedBy: () => eventually(async () => closeCode),
    close: () => {
      socket.close(1000, "done");
    },
  };
}
