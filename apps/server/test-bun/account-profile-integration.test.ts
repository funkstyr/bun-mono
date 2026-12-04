// Integration test for `account.updateProfile`: better-auth answers a profile
// save with fresh session cookies (with `session.cookieCache` on, a cookie
// cache holding the new name), and they must reach the browser or its cached
// session keeps the old name.
// Runs under Bun's native test runner alongside `ws-integration.test.ts`,
// for the same reasons (Bun.serve contract, better-auth cookie sessions).
//
// Run with: bun --filter server test:bun

import { createClient } from "@libsql/client";
import { ORPCError, safe } from "@orpc/client";
import { type } from "arktype";
import { betterAuth } from "better-auth";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdirSync, rmSync } from "node:fs";
import { resolve as resolvePath } from "node:path";

import { updateProfileKeepingSession } from "@projects/api/lib/update-profile";
import { applyMigrations } from "@projects/db/test-migrate";

import { cookieHeader, hashHeavyTimeoutMs, password, signUp, storeCookies } from "./account-device";
import type { Device } from "./account-device";
import { freePort } from "./free-port";

const TEST_PORT = await freePort();
const BASE_URL = `http://localhost:${TEST_PORT}`;

const here = import.meta.dirname;
const tmpDir = resolvePath(here, "..", ".vitest-tmp-profile");
const dbFile = resolvePath(tmpDir, "test.db");

// Env BEFORE importing ../src/index — see ws-integration.test.ts for context.
process.env["DATABASE_URL"] = `file:${dbFile}`;

process.env["BETTER_AUTH_SECRET"] = "test-secret-32-chars-long-1234567";

process.env["BETTER_AUTH_URL"] = BASE_URL;

process.env["CORS_ORIGIN"] = BASE_URL;

process.env["NODE_ENV"] = "test";

let server: ReturnType<typeof Bun.serve> | null = null;

// Setup migrates a fresh DB and cold-imports the whole server, which can
// pass bun's 5 s hook default on a loaded CI runner (turbo runs every
// package's tests at once).
const SETUP_TIMEOUT_MS = 30_000;

beforeAll(async () => {
  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(tmpDir, { recursive: true });
  const client = createClient({ url: `file:${dbFile}` });
  await applyMigrations(client);
  client.close();

  const mod = await import("../src/index");
  server = Bun.serve({
    port: TEST_PORT,
    fetch: mod.default.fetch,
    websocket: mod.default.websocket,
  });
}, SETUP_TIMEOUT_MS);

afterAll(async () => {
  await server?.stop(true);
});

const sessionBody = type({ user: { name: "string" } }).or("null");

async function sessionName(device: Device): Promise<string | undefined> {
  const response = await fetch(`${BASE_URL}/api/auth/get-session`, {
    headers: { Cookie: cookieHeader(device.cookies) },
  });

  const body = sessionBody.assert(await response.json());

  return body?.user.name;
}

function cookieNames(setCookies: Array<string>): Array<string> {
  return setCookies.map((cookie) => cookie.slice(0, cookie.indexOf("=")));
}

describe("account.updateProfile", () => {
  it(
    "sends better-auth's refreshed session cookie, and later calls see the new name",
    async () => {
      const { device } = await signUp(BASE_URL, "pat-rename");

      const result = await device.rpc.account.updateProfile({
        name: "Pat Renamed",
        username: "Pat_Renamed",
      });

      expect(result).toEqual({ ok: true });

      // The forwarding itself: with the app's cookie cache off, the session
      // read below would see the new name either way.
      expect(cookieNames(device.lastSetCookies)).toContain("better-auth.session_token");
      expect(await sessionName(device)).toBe("Pat Renamed");
    },
    hashHeavyTimeoutMs,
  );

  it(
    "refuses a taken username with the username conflict",
    async () => {
      const { device: first } = await signUp(BASE_URL, "pat-first");
      const { device: second } = await signUp(BASE_URL, "pat-second");

      await first.rpc.account.updateProfile({ name: "Pat First", username: "pat_taken" });

      const { error } = await safe(
        second.rpc.account.updateProfile({ name: "Pat Second", username: "pat_taken" }),
      );

      if (!(error instanceof ORPCError)) {
        throw new Error("expected an ORPCError from updateProfile");
      }

      expect(error.code).toBe("CONFLICT");
      expect(error.message).toBe("That username is already taken");
      expect(error.data).toEqual({ field: "username", reason: "taken" });
      expect(second.lastSetCookies).toEqual([]);
    },
    hashHeavyTimeoutMs,
  );
});

// The app runs with the cookie cache off, so this builds the same better-auth
// over the same database with it on, and drives the procedure's logic with it.
// Imported after the env is set, like ../src/index.
async function createCachedAuth() {
  const { auth } = await import("@projects/auth");

  return betterAuth({
    ...auth.options,
    session: { cookieCache: { enabled: true, maxAge: 300 } },
  });
}

describe("account.updateProfile with session.cookieCache on", () => {
  let cachedAuth: Awaited<ReturnType<typeof createCachedAuth>>;

  beforeAll(async () => {
    cachedAuth = await createCachedAuth();
  });

  async function cachedSessionName(
    cookies: Map<string, string>,
    disableCookieCache = false,
  ): Promise<string | undefined> {
    const session = await cachedAuth.api.getSession({
      headers: new Headers({ Cookie: cookieHeader(cookies) }),
      query: { disableCookieCache },
    });

    return session?.user.name;
  }

  async function signUpCached(slug: string, name: string): Promise<Map<string, string>> {
    const { headers } = await cachedAuth.api.signUpEmail({
      body: { email: `${slug}@test.local`, password, name },
      returnHeaders: true,
    });

    const cookies = new Map<string, string>();
    storeCookies(cookies, headers);

    return cookies;
  }

  it(
    "refreshes the cached session, so later calls see the new name without a reload",
    async () => {
      const before = await signUpCached("pat-cached", "Pat Cached");

      expect(before.has("better-auth.session_data")).toBe(true);

      const resHeaders = new Headers();

      await updateProfileKeepingSession(
        (request) => cachedAuth.api.updateUser(request),
        { name: "Pat Recached", username: "Pat_Recached" },
        new Headers({ Cookie: cookieHeader(before) }),
        resHeaders,
      );

      const after = new Map(before);
      storeCookies(after, resHeaders);

      // The cookies this device holds after the save: the cache has the new name.
      expect(await cachedSessionName(after)).toBe("Pat Recached");

      // Without them the cache still holds the old name; that is what forwarding fixes.
      expect(await cachedSessionName(before)).toBe("Pat Cached");

      // The profile form's refetch (disableCookieCache) reads past the cache either way.
      expect(await cachedSessionName(before, true)).toBe("Pat Recached");
    },
    hashHeavyTimeoutMs,
  );
});
