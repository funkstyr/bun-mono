// Integration test for `account.changePassword` over the real `/rpc` route:
// better-auth revokes every session and issues a new one for this device, so
// its `Set-Cookie` must reach the response or the device signs itself out.
// Runs under Bun's native test runner alongside `ws-integration.test.ts`,
// for the same reasons (Bun.serve contract, better-auth cookie sessions).
//
// Run with: bun --filter server test:bun

import { createClient } from "@libsql/client";
import { createORPCClient, ORPCError, safe } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdirSync, rmSync } from "node:fs";
import { resolve as resolvePath } from "node:path";

import type { AppRouter } from "@projects/api/routers/index";
import { applyMigrations } from "@projects/db/test-migrate";

const TEST_PORT = 3989;
const BASE_URL = `http://localhost:${TEST_PORT}`;

const here = import.meta.dirname;
const tmpDir = resolvePath(here, "..", ".vitest-tmp-password");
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

// One device's cookies, kept up to date from every response like a browser.
type Device = {
  rpc: RouterClient<AppRouter>;
  cookies: Map<string, string>;
};

function storeCookies(cookies: Map<string, string>, response: Response): void {
  for (const header of response.headers.getSetCookie()) {
    const [pair = ""] = header.split(";");
    const separator = pair.indexOf("=");
    const name = pair.slice(0, separator);
    const value = pair.slice(separator + 1);

    if (value === "" || /max-age=0/i.test(header)) {
      cookies.delete(name);
    } else {
      cookies.set(name, value);
    }
  }
}

function cookieHeader(cookies: Map<string, string>): string {
  return [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
}

async function deviceFetch(cookies: Map<string, string>, request: Request): Promise<Response> {
  const headers = new Headers(request.headers);
  headers.set("Cookie", cookieHeader(cookies));

  const response = await fetch(new Request(request, { headers }));
  storeCookies(cookies, response);

  return response;
}

async function authPost(
  cookies: Map<string, string>,
  path: string,
  body: Record<string, string>,
): Promise<void> {
  const response = await deviceFetch(
    cookies,
    new Request(`${BASE_URL}/api/auth/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

  if (!response.ok) {
    throw new Error(`${path} failed: ${response.status} ${await response.text()}`);
  }
}

function newDevice(): Device {
  const cookies = new Map<string, string>();

  const link = new RPCLink({
    url: `${BASE_URL}/rpc`,
    fetch: (request) => deviceFetch(cookies, request),
  });

  return { rpc: createORPCClient<RouterClient<AppRouter>>(link), cookies };
}

const password = "password123";

// Each sign-up, sign-in and password change hashes a password (~1 s apiece on CI), so these tests
// run past bun's 5 s default.
const hashHeavyTimeoutMs = 20_000;

async function signUp(name: string): Promise<{ email: string; device: Device }> {
  const email = `${name}@test.local`;
  const device = newDevice();

  await authPost(device.cookies, "sign-up/email", { email, password, name });

  return { email, device };
}

async function signIn(email: string, withPassword: string): Promise<Device> {
  const device = newDevice();

  await authPost(device.cookies, "sign-in/email", { email, password: withPassword });

  return device;
}

describe("account.changePassword", () => {
  it(
    "keeps this device signed in and signs every other device out",
    async () => {
      const { email, device } = await signUp("pat-change");
      const otherDevice = await signIn(email, password);
      const newPassword = `${password}-changed`;

      const result = await device.rpc.account.changePassword({
        currentPassword: password,
        newPassword,
      });

      expect(result).toEqual({ ok: true });

      const sessions = await device.rpc.account.listSessions();

      expect(sessions).toHaveLength(1);
      expect(sessions[0]?.isCurrent).toBe(true);

      const { error } = await safe(otherDevice.rpc.account.listSessions());

      if (!(error instanceof ORPCError)) {
        throw new Error("expected the other device's call to be refused");
      }

      expect(error.code).toBe("UNAUTHORIZED");

      // Throws unless the new password signs in.
      await signIn(email, newPassword);
    },
    hashHeavyTimeoutMs,
  );

  it(
    "refuses a wrong current password with the currentPassword field error",
    async () => {
      const { device } = await signUp("pat-wrong");

      const { error } = await safe(
        device.rpc.account.changePassword({
          currentPassword: "not-my-password",
          newPassword: "whatever-new-1",
        }),
      );

      if (!(error instanceof ORPCError)) {
        throw new Error("expected an ORPCError from changePassword");
      }

      expect(error.code).toBe("BAD_REQUEST");
      expect(error.data).toEqual({ field: "currentPassword", reason: "invalid" });

      const sessions = await device.rpc.account.listSessions();

      expect(sessions).toHaveLength(1);
    },
    hashHeavyTimeoutMs,
  );
});
