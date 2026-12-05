import { createClient } from "@libsql/client";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

// The migrate entry as the container runs it: a separate Bun process.
const migrateEntry = new URL("./migrate.ts", import.meta.url).pathname;

function runMigrate(databaseUrl: string | undefined) {
  const { DATABASE_URL: _inherited, ...env } = process.env;

  if (databaseUrl !== undefined) {
    env["DATABASE_URL"] = databaseUrl;
  }

  return spawnSync("bun", [migrateEntry], { env, encoding: "utf8" });
}

async function query(url: string, sql: string): Promise<Array<unknown>> {
  const client = createClient({ url });

  try {
    return (await client.execute(sql)).rows;
  } finally {
    client.close();
  }
}

let dir = "";

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "server-migrate-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("migrate", () => {
  it("creates the database file, folder included, and applies the schema", async () => {
    const url = `file:${join(dir, "nested", "local.db")}`;

    const result = runMigrate(url);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("database is up to date");

    const tables = await query(url, "select name from sqlite_master where name = 'user'");

    expect(tables).toHaveLength(1);
  });

  it("is a no-op on a database that's already up to date", async () => {
    const url = `file:${join(dir, "local.db")}`;

    expect(runMigrate(url).status).toBe(0);
    expect(runMigrate(url).status).toBe(0);

    const applied = await query(url, "select id from __drizzle_migrations");

    expect(applied).toHaveLength(1);
  });

  it("exits 1 when DATABASE_URL is unset", () => {
    const result = runMigrate(undefined);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("DATABASE_URL is unset");
  });

  it("exits 1 when the database can't be migrated", () => {
    const result = runMigrate("libsql://");

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("migrate: failed");
  });
});
