// Integration test for `account.changePassword` over the real `/rpc` route:
// better-auth revokes every session and issues a new one for this device, so
// its `Set-Cookie` must reach the response or the device signs itself out.
// Runs under Bun's native test runner alongside `ws-integration.test.ts`,
// for the same reasons (Bun.serve contract, better-auth cookie sessions).
//
// Run with: bun --filter server test:bun

import { createClient } from "@libsql/client";
import { ORPCError, safe } from "@orpc/client";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdirSync, rmSync } from "node:fs";
import { resolve as resolvePath } from "node:path";

import { applyMigrations } from "@projects/db/test-migrate";

import {
  hashHeavyTimeoutMs,
  password,
  signIn as signInAt,
  signUp as signUpAt,
} from "./account-device";
import type { Device } from "./account-device";
import { freePort } from "./free-port";

const TEST_PORT = await freePort();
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

function signUp(name: string): Promise<{ email: string; device: Device }> {
  return signUpAt(BASE_URL, name);
}

function signIn(email: string, withPassword: string): Promise<Device> {
  return signInAt(BASE_URL, email, withPassword);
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
