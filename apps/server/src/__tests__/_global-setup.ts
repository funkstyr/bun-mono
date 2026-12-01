import { createClient } from "@libsql/client";
import { mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

import { applyMigrations } from "@bun-mono/db/test-migrate";

const here = import.meta.dirname;
const tmpDir = resolve(here, "../../.vitest-tmp");
const dbFile = resolve(tmpDir, "test.db");

export async function setup(): Promise<void> {
  // Fresh DB per test run.
  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(tmpDir, { recursive: true });

  const client = createClient({ url: `file:${dbFile}` });
  await applyMigrations(client);
  client.close();
}

export async function teardown(): Promise<void> {
  rmSync(tmpDir, { recursive: true, force: true });
}
