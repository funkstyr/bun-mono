# packages/auth

better-auth configuration with the drizzle adapter. Consumed by `apps/server` (mounted) and `apps/web` (client).

## Layout

```
src/
├── index.ts                  # better-auth instance + exports
└── reserved-usernames.ts     # Reserved-name list + isReservedUsername (sign-up validation; + .test.ts)
```

## Commands

| Command                                   | Purpose        |
| ----------------------------------------- | -------------- |
| `bun --filter @projects/auth dev`         | tsdown --watch |
| `bun --filter @projects/auth build`       | tsdown         |
| `bun --filter @projects/auth check-types` | tsc --build    |
| `bun --filter @projects/auth test`        | vitest run     |

## Gotchas

- Schema lives in `@projects/db`; this package wires the drizzle adapter to it. If you add an auth table column, do it in `db/src/schema/auth.ts` and re-run `bun db:generate`.
- Env vars are typed in `@projects/env/server` — don't read `process.env` directly.
- Client wiring lives in `apps/web/src/lib/auth-client.ts`. Public auth surface (sign-in URLs, providers) is configured here.
- `session.cookieCache` is off. A test that needs it on builds its own instance with `betterAuth({ ...auth.options, session: { cookieCache: … } })` (see `apps/server/test-bun/account-profile-integration.test.ts`). Before turning it on for the app, every procedure that changes the session must forward better-auth's `Set-Cookie` (see `packages/api/CLAUDE.md`).
