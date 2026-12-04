// Integration test for the 10-Membership soft cap on `room.create` and the
// orpc `room.leave` procedure. Runs under Bun's native test runner
// alongside `ws-integration.test.ts` — same reasons (Bun.serve contract,
// better-auth cookie session lookup).
//
// Run with: bun --filter server test:bun

import { createClient } from "@libsql/client";
import { createORPCClient, isDefinedError, ORPCError, safe } from "@orpc/client";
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
const tmpDir = resolvePath(here, "..", ".vitest-tmp-cap");
const dbFile = resolvePath(tmpDir, "test.db");

// Env BEFORE importing ../src/index — see ws-integration.test.ts for context.
process.env["DATABASE_URL"] = `file:${dbFile}`;

process.env["BETTER_AUTH_SECRET"] = "test-secret-32-chars-long-1234567";

process.env["BETTER_AUTH_URL"] = `http://localhost:${TEST_PORT}`;

process.env["CORS_ORIGIN"] = `http://localhost:${TEST_PORT}`;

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

// Appends the durable `room.closed` to a Room's log, as a host's close does.
// Through the server's own `db`: Bun runs every test-bun file in one process,
// so `@projects/db` may hold another file's DATABASE_URL.
async function markClosed(slug: string): Promise<void> {
  const { db } = await import("@projects/db");

  await db.$client.execute({
    sql: `INSERT INTO room_event (room_id, position, id, kind, from_user_id, payload, ts)
          SELECT id, 0, 'closed-' || slug, 'room.closed', NULL, '{}', 1000 FROM room WHERE slug = ?`,
    args: [slug],
  });
}

function rpcClient(cookie: string): RouterClient<AppRouter> {
  const link = new RPCLink({
    url: `http://localhost:${TEST_PORT}/rpc`,
    headers: { Cookie: cookie },
  });

  return createORPCClient<RouterClient<AppRouter>>(link);
}

describe("room.create — 10-Membership soft cap + room.leave", () => {
  it("blocks the 11th create with MEMBERSHIP_CAP_EXCEEDED, then unblocks after leaving one", async () => {
    const a = await signup("alice-cap");
    const client = rpcClient(a.cookie);

    // Create 10 Rooms — should all succeed, putting alice exactly at the cap.
    const slugs: Array<string> = [];

    for (let i = 0; i < 10; i++) {
      // eslint-disable-next-line no-await-in-loop -- one-at-a-time is fine for a fixture loop
      const { slug } = await client.room.create({ kind: "chat" });
      slugs.push(slug);
    }

    expect(slugs).toHaveLength(10);

    // The 11th must be rejected with the typed cap error.
    const { error: capError } = await safe(client.room.create({ kind: "chat" }));

    if (!isDefinedError(capError)) {
      throw new Error("expected a defined MEMBERSHIP_CAP_EXCEEDED error");
    }

    expect(capError.code).toBe("MEMBERSHIP_CAP_EXCEEDED");
    expect(capError.data.cap).toBe(10);
    expect(capError.data.memberships).toHaveLength(10);

    // Leave one Room — slot is released, count drops to 9.
    const leaveSlug = slugs[0]!;
    const leaveResult = await client.room.leave({ slug: leaveSlug });
    expect(leaveResult).toEqual({ ok: true });

    // Retry create — succeeds now that we're below the cap.
    const { slug: newSlug } = await client.room.create({ kind: "chat" });
    expect(newSlug).toBeTruthy();
    expect(newSlug).not.toBe(leaveSlug);
  });

  it("a closed Room frees its cap slot and leaves room.list and the cap error's Memberships", async () => {
    const b = await signup("bob-closed");
    const client = rpcClient(b.cookie);

    const slugs: Array<string> = [];

    for (let i = 0; i < 10; i++) {
      // eslint-disable-next-line no-await-in-loop -- one-at-a-time is fine for a fixture loop
      const { slug } = await client.room.create({ kind: "chat" });
      slugs.push(slug);
    }

    const closedSlug = slugs[0]!;
    await markClosed(closedSlug);

    const listed = await client.room.list();
    expect(listed.map((r) => r.slug)).not.toContain(closedSlug);
    expect(listed).toHaveLength(9);

    // The closed Room's slot is free: Bob, at the cap before, can open another.
    await client.room.create({ kind: "chat" });

    const { error: capError } = await safe(client.room.create({ kind: "chat" }));

    if (!isDefinedError(capError)) {
      throw new Error("expected a defined MEMBERSHIP_CAP_EXCEEDED error");
    }

    expect(capError.data.memberships).toHaveLength(10);
    expect(capError.data.memberships.map((m) => m.slug)).not.toContain(closedSlug);
  });

  it("room.leave rejects callers who are not a Member of the Room", async () => {
    const owner = await signup("owner");
    const intruder = await signup("intruder");
    const ownerClient = rpcClient(owner.cookie);
    const intruderClient = rpcClient(intruder.cookie);

    const { slug } = await ownerClient.room.create({ kind: "chat" });

    const { error } = await safe(intruderClient.room.leave({ slug }));

    if (!(error instanceof ORPCError)) {
      throw new Error("expected an ORPCError from room.leave");
    }

    expect(error.code).toBe("NOT_FOUND");
  });
});
