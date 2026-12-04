// Integration test for the `/ws/room/:slug` route on the hono app.
//
// Runs under Bun's native test runner (`bun test`) because:
//   - `apps/server/src/index.ts` imports `hono/bun` which references `Bun` at
//     module load time;
//   - `Bun.serve` is the only HTTP server in this app's contract;
//   - Bun's `WebSocket` accepts custom request headers (the better-auth session
//     cookie), which Node's `ws`-free environment doesn't.
//
// Vitest is configured (in `vitest.config.ts`) to skip the `test-bun/` directory
// so this file does NOT run as part of `bun --filter server test`. Run with:
//
//   bun --filter server test:bun

import { createClient } from "@libsql/client";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { type } from "arktype";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdirSync, rmSync } from "node:fs";
import { resolve as resolvePath } from "node:path";

import type { AppRouter } from "@projects/api/routers/index";
import { applyMigrations } from "@projects/db/test-migrate";

import { freePort } from "./free-port";

const TEST_PORT = await freePort();

const here = import.meta.dirname;

// Its own directory: vitest's global setup wipes `.vitest-tmp`, and turbo runs
// `test` and `test:bun` at the same time.
const tmpDir = resolvePath(here, "..", ".vitest-tmp-ws");
const dbFile = resolvePath(tmpDir, "test.db");

// Set env BEFORE importing ../src/index — `@projects/env/server` reads
// process.env at module init and `@projects/db` opens libsql in the same tick.
process.env["DATABASE_URL"] = `file:${dbFile}`;

process.env["BETTER_AUTH_SECRET"] = "test-secret-32-chars-long-1234567";

process.env["BETTER_AUTH_URL"] = `http://localhost:${TEST_PORT}`;

const ALLOWED_ORIGIN = `http://localhost:${TEST_PORT}`;

process.env["CORS_ORIGIN"] = ALLOWED_ORIGIN;

process.env["NODE_ENV"] = "test";

let server: ReturnType<typeof Bun.serve> | null = null;

async function resetDb(): Promise<void> {
  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(tmpDir, { recursive: true });
  const client = createClient({ url: `file:${dbFile}` });
  await applyMigrations(client);
  client.close();
}

async function startServer(): Promise<void> {
  const mod = await import("../src/index");

  if (!mod.default.websocket) {
    throw new Error("apps/server default export missing `websocket`");
  }

  server = Bun.serve({
    port: TEST_PORT,
    fetch: mod.default.fetch,
    websocket: mod.default.websocket,
  });
}

// Setup migrates a fresh DB and cold-imports the whole server, which can
// pass bun's 5 s hook default on a loaded CI runner (turbo runs every
// package's tests at once).
const SETUP_TIMEOUT_MS = 30_000;

beforeAll(async () => {
  // Fresh DB once per file. We can't reset between tests — the libsql client
  // inside `@projects/db` caches its connection at module load, so moving the
  // backing file mid-run yields SQLITE_READONLY_DBMOVED. Each test uses a
  // distinct test user to avoid email-uniqueness collisions.
  await resetDb();
  await startServer();
}, SETUP_TIMEOUT_MS);

afterAll(async () => {
  await server?.stop(true);
});

const signupResponse = type({ user: { id: "string" } });

async function signup(name: string): Promise<{ userId: string; cookie: string }> {
  const email = `${name}@test.local`;

  const res = await fetch(`http://localhost:${TEST_PORT}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "password123", name }),
  });

  if (!res.ok) {
    throw new Error(`signup failed: ${res.status} ${await res.text()}`);
  }

  const setCookie = res.headers.get("set-cookie");

  if (!setCookie) {
    throw new Error("no cookie set");
  }

  const cookie = setCookie.split(";")[0]!;
  const body = signupResponse.assert(await res.json());

  return { userId: body.user.id, cookie };
}

function rpcClient(cookie: string): RouterClient<AppRouter> {
  const link = new RPCLink({
    url: `http://localhost:${TEST_PORT}/rpc`,
    headers: { Cookie: cookie },
  });

  return createORPCClient<RouterClient<AppRouter>>(link);
}

async function createRoom(
  cookie: string,
  kind: "chat" | "royalty" | "tictactoe" = "chat",
): Promise<string> {
  const client = rpcClient(cookie);
  const { slug } = await client.room.create({ kind });

  return slug;
}

// Every server frame is an envelope with a `kind` discriminator; tests parse
// the rest of the shape per-kind via `.assert` on the event they await.
const serverFrame = type({ kind: "string", payload: "unknown" });

type ServerFrame = typeof serverFrame.infer;

type Buffered = {
  ws: WebSocket;
  queue: Array<ServerFrame>;
  waiters: Array<(m: ServerFrame) => void>;
};

function openWs(slug: string, cookie: string | null): Promise<Buffered> {
  return new Promise((resolve, reject) => {
    const url = `ws://localhost:${TEST_PORT}/ws/room/${slug}`;

    // Bun's WebSocket accepts a 2nd-arg `headers` option (not in browser spec).
    // A browser always sends `Origin`; the route refuses a handshake without one.
    const headers = cookie
      ? { Origin: ALLOWED_ORIGIN, Cookie: cookie }
      : { Origin: ALLOWED_ORIGIN };

    const ws = new WebSocket(url, { headers });

    // Attach the message listener BEFORE `open` resolves so we don't miss the
    // first snapshot frame between the handshake and the listener.
    const queue: Array<ServerFrame> = [];
    const waiters: Array<(m: ServerFrame) => void> = [];
    ws.addEventListener("message", (ev) => {
      const msg = serverFrame.assert(JSON.parse(String(ev.data)));
      const waiter = waiters.shift();

      if (waiter) {
        waiter(msg);
      } else {
        queue.push(msg);
      }
    });

    ws.addEventListener("open", () => resolve({ ws, queue, waiters }), { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
}

function nextMessage(b: Buffered, kind: string, timeoutMs = 2000): Promise<ServerFrame> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout waiting for ${kind}`)), timeoutMs);

    const tryConsume = (msg: ServerFrame): boolean => {
      if (msg.kind === kind) {
        clearTimeout(timer);
        resolve(msg);

        return true;
      }

      return false;
    };

    // Drain already-queued messages first.
    while (b.queue.length > 0) {
      const msg = b.queue.shift()!;

      if (tryConsume(msg)) {
        return;
      }
    }

    // Otherwise wait for the next arrival.
    const onArrival = (msg: ServerFrame): void => {
      if (!tryConsume(msg)) {
        b.waiters.push(onArrival);
      }
    };

    b.waiters.push(onArrival);
  });
}

const chatMessageSent = type({ payload: { text: "string" }, from: "string" });

const roomSnapshot = type({ payload: { yourRole: "string", yourUserId: "string | null" } });

const intentRejected = type({ payload: { intentId: "string" } });

// A raw handshake request, so the test sees the HTTP status a refused upgrade
// returns (a `WebSocket` only reports a generic error).
function upgradeRequest(slug: string, headers: Record<string, string>): Promise<Response> {
  return fetch(`http://localhost:${TEST_PORT}/ws/room/${slug}`, {
    headers: {
      Connection: "Upgrade",
      Upgrade: "websocket",
      "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
      "Sec-WebSocket-Version": "13",
      ...headers,
    },
  });
}

describe("ws integration — Origin check", () => {
  it("refuses a signed-in upgrade from another site with 403", async () => {
    const o = await signup("olive");
    const slug = await createRoom(o.cookie);

    const res = await upgradeRequest(slug, { Cookie: o.cookie, Origin: "https://evil.example" });

    expect(res.status).toBe(403);
  });

  it("refuses an upgrade with no Origin header with 403", async () => {
    const p = await signup("pat");
    const slug = await createRoom(p.cookie);

    const res = await upgradeRequest(slug, { Cookie: p.cookie });

    expect(res.status).toBe(403);
  });

  it("refuses a foreign Origin before looking up the Room", async () => {
    const res = await upgradeRequest("no-such-room", { Origin: "https://evil.example" });

    expect(res.status).toBe(403);
  });

  it("accepts an upgrade from the configured web origin", async () => {
    const q = await signup("quinn");
    const slug = await createRoom(q.cookie);

    const buf = await openWs(slug, q.cookie);

    const snap = roomSnapshot.assert(await nextMessage(buf, "room.snapshot"));

    expect(snap.payload.yourUserId).toBe(q.userId);
    buf.ws.close();
  });
});

describe("ws integration", () => {
  it("two members exchange a chat message", async () => {
    const a = await signup("alice");
    const b = await signup("bob");
    const slug = await createRoom(a.cookie);

    const wsA = await openWs(slug, a.cookie);
    const wsB = await openWs(slug, b.cookie);

    await nextMessage(wsA, "room.snapshot");
    await nextMessage(wsB, "room.snapshot");

    const intent = {
      kind: "chat.send_message",
      payload: { text: "hello" },
      intentId: "i-1",
    };

    wsA.ws.send(JSON.stringify(intent));

    const ev = chatMessageSent.assert(await nextMessage(wsB, "chat.message_sent"));

    expect(ev.payload.text).toBe("hello");
    expect(ev.from).toBe(a.userId);

    wsA.ws.close();
    wsB.ws.close();
  });

  it("attaches a cookie-less WS connection as a Spectator (snapshot.yourRole === 'spectator')", async () => {
    // The spectator slice (PR #45) removed the 4401 unauthorised path —
    // an anonymous WS connection now stays open and receives a Spectator
    // snapshot. This test pins the new contract so a future regression
    // doesn't silently re-introduce the close.
    const c = await signup("carol");
    const slug = await createRoom(c.cookie);

    const buf = await openWs(slug, null);

    const snap = roomSnapshot.assert(await nextMessage(buf, "room.snapshot"));

    expect(snap.payload.yourRole).toBe("spectator");
    expect(snap.payload.yourUserId).toBeNull();
    buf.ws.close();
  });

  it("rejects empty text with intent_rejected, no broadcast", async () => {
    const d = await signup("dan");
    const slug = await createRoom(d.cookie);
    const buf = await openWs(slug, d.cookie);
    await nextMessage(buf, "room.snapshot");

    buf.ws.send(
      JSON.stringify({
        kind: "chat.send_message",
        payload: { text: "" },
        intentId: "i-bad",
      }),
    );

    const rejected = intentRejected.assert(await nextMessage(buf, "room.intent_rejected"));

    expect(rejected.payload.intentId).toBe("i-bad");
    buf.ws.close();
  });
});

const royaltyTable = type({
  payload: { phase: "string", gameNumber: "number", log: "unknown[]", myHand: "null" },
});

describe("ws integration — Royalty Room", () => {
  it("opens in a lobby; once a Member deals, a Spectator watches four bots play live", async () => {
    const host = await signup("royal-host");
    const slug = await createRoom(host.cookie, "royalty");

    const buf = await openWs(slug, null);

    const snap = roomSnapshot.assert(await nextMessage(buf, "room.snapshot"));
    const first = royaltyTable.assert(await nextMessage(buf, "royalty.state_snapshot"));

    expect(snap.payload.yourRole).toBe("spectator");
    expect(first.payload.gameNumber).toBe(0);

    const hostWs = await openWs(slug, host.cookie);
    await nextMessage(hostWs, "room.snapshot");
    hostWs.ws.send(JSON.stringify({ kind: "royalty.start", payload: {}, intentId: "start" }));

    const started = await nextMessage(buf, "royalty.game_started");

    expect(started.payload).toEqual({ gameNumber: 1, opener: expect.any(Number) });

    // The opener's bot plays BOT_PLAY_MS (500ms) after the deal.
    await nextMessage(buf, "royalty.hand_played", 3000);

    buf.ws.close();
    hostWs.ws.close();
  });

  it("a Member takes a Seat in the lobby and is dealt their own hand", async () => {
    const host = await signup("royal-seat");
    const slug = await createRoom(host.cookie, "royalty");
    const buf = await openWs(slug, host.cookie);
    await nextMessage(buf, "room.snapshot");

    buf.ws.send(JSON.stringify({ kind: "royalty.claim_seat", payload: {}, intentId: "claim" }));
    await nextMessage(buf, "royalty.seat_changed");
    buf.ws.send(JSON.stringify({ kind: "royalty.start", payload: {}, intentId: "start" }));
    await nextMessage(buf, "royalty.game_started");

    const dealt = seatedTable.assert(await nextMessage(buf, "royalty.state_snapshot"));

    expect(dealt.payload.mySeat).toBe(0);
    expect(dealt.payload.myHand).toHaveLength(13);
    buf.ws.close();
  });

  it("rejects a bot_tick a client tries to forge", async () => {
    const eve = await signup("royal-eve");
    const slug = await createRoom(eve.cookie, "royalty");
    const buf = await openWs(slug, eve.cookie);
    await nextMessage(buf, "room.snapshot");

    buf.ws.send(
      JSON.stringify({
        kind: "royalty.bot_tick",
        payload: { action: "deal", seed: 1 },
        intentId: "forged",
      }),
    );

    const rejected = intentRejected.assert(await nextMessage(buf, "room.intent_rejected"));

    expect(rejected.payload.intentId).toBe("forged");
    buf.ws.close();
  });
});

const seatedTable = type({ payload: { mySeat: "number | null", myHand: "unknown[] | null" } });

const tictactoeBoard = type({
  payload: {
    board: "unknown[]",
    mySide: "'X' | 'O' | null",
    players: { X: "string", O: "string | null" },
  },
});

describe("ws integration — tic-tac-toe Room", () => {
  it("two signed-in Users play X and O against each other", async () => {
    const xUser = await signup("ttt-x");
    const oUser = await signup("ttt-o");
    const slug = await createRoom(xUser.cookie, "tictactoe");

    const x = await openWs(slug, xUser.cookie);
    const o = await openWs(slug, oUser.cookie);

    await nextMessage(x, "tictactoe.state_snapshot");
    await nextMessage(o, "tictactoe.state_snapshot");

    x.ws.send(JSON.stringify({ kind: "tictactoe.move", payload: { cell: 4 }, intentId: "x-1" }));
    await nextMessage(o, "tictactoe.moved");

    o.ws.send(JSON.stringify({ kind: "tictactoe.move", payload: { cell: 0 }, intentId: "o-1" }));
    await nextMessage(x, "tictactoe.moved");
    await nextMessage(x, "tictactoe.moved");

    const seen = tictactoeBoard.assert(await nextMessage(x, "tictactoe.state_snapshot"));

    expect(seen.payload.mySide).toBe("X");
    expect(seen.payload.players).toEqual({ X: xUser.userId, O: oUser.userId });
    expect(seen.payload.board).toEqual(["O", null, null, null, "X", null, null, null, null]);

    x.ws.close();
    o.ws.close();
  });
});
