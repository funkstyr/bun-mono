import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";

export interface MigrateOptions {
  /** A libsql URL: `file:` for a local SQLite file, or `libsql:` / `https:` for a remote database. */
  url: string;
  /** The drizzle migrations folder (`src/migrations` in this package). */
  migrationsFolder: string;
}

/**
 * Applies the pending drizzle migrations to the database at `url`. Migrations
 * already recorded in `__drizzle_migrations` are skipped, so a second run is a
 * no-op. For a `file:` URL, the file's folder is created first.
 */
export async function migrateDatabase({ url, migrationsFolder }: MigrateOptions): Promise<void> {
  if (url.startsWith("file:")) {
    await mkdir(dirname(resolve(url.slice("file:".length))), { recursive: true });
  }

  const client = createClient({ url });

  try {
    await migrate(drizzle(client), { migrationsFolder });
  } finally {
    client.close();
  }
}
