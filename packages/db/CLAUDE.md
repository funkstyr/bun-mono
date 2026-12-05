# packages/db

Drizzle ORM schema + libsql client. Source of truth for all DB tables and migrations.

## Layout

```
src/
├── index.ts          # Client + schema re-exports
├── migrate.ts        # migrateDatabase: drizzle migrator against any libsql URL (server container start)
├── test-migrate.ts   # Applies the migration SQL to a fresh libsql client in tests
├── migrations/       # drizzle-kit output (generated; never hand-edit)
└── schema/
    ├── auth.ts       # better-auth tables
    └── room.ts       # Rooms, Room members, Room events
drizzle.config.ts     # drizzle-kit config (driver, schema path, out dir)
```

## Commands

All `db:*` commands are exposed at the **repo root** and proxied here:

| Root command      | Purpose                                              |
| ----------------- | ---------------------------------------------------- |
| `bun db:local`    | `turso dev --db-file local.db` — local libsql server |
| `bun db:push`     | `drizzle-kit push` — push schema directly (dev only) |
| `bun db:generate` | Generate migration SQL from schema changes           |
| `bun db:migrate`  | Apply migrations                                     |
| `bun db:studio`   | Open Drizzle Studio                                  |
| `bun db:check`    | Fail if the schema has unmigrated changes (CI gate)  |

## Gotchas

- **Schema changes**: edit `src/schema/*.ts`, then `bun db:generate` to produce migration SQL. Commit the generated SQL.
- **better-auth tables** are managed via better-auth's CLI conventions — if you change the auth schema, regenerate via better-auth and adjust `packages/auth` in lockstep.
- `db:push` skips migrations — only use in local dev. Production paths must go through `db:generate` → `db:migrate`.
- Env vars are typed in `@projects/env/server` (e.g. `DATABASE_URL`, auth tokens).
