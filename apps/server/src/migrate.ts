// Applies the database migrations to DATABASE_URL, then exits: the server's
// container runs it before `dist/index.mjs`, so the server never starts on a
// stale schema. Exits 1 when DATABASE_URL is unset or a migration fails.
import { resolve } from "node:path";

import { migrateDatabase } from "@projects/db/migrate";

// From src/ or dist/ alike (both sit one level under apps/server); the
// container keeps the repo's layout for this folder.
const migrationsFolder = resolve(import.meta.dirname, "../../../packages/db/src/migrations");

// Raw, not @projects/env/server: migrating needs only DATABASE_URL, and that
// schema would also demand the auth settings and load a local .env.
const url = process.env["DATABASE_URL"];

if (url === undefined || url === "") {
  console.error("migrate: DATABASE_URL is unset");
  process.exit(1);
}

try {
  await migrateDatabase({ url, migrationsFolder });
} catch (error) {
  console.error("migrate: failed", error);
  process.exit(1);
}

process.stdout.write("migrate: database is up to date\n");
