# packages/api

oRPC routers, contracts, and shared schemas. Consumed by `apps/server` (mounts the routers) and `apps/web` (typed client via `@orpc/client`).

## Layout

```
src/
├── index.ts                  # Public exports (+ .test.ts)
├── context.ts                # oRPC context (auth, db, request, …)
├── routers/
│   ├── index.ts              # Root router composition
│   ├── account.ts            # Per-feature routers
│   └── room.ts               # Rooms: create, list, leave
└── lib/
    ├── validate-username.ts  # + .test.ts
    ├── parse-user-agent.ts   # + .test.ts
    ├── change-password.ts    # + .test.ts — account.changePassword's logic, better-auth call injected
    ├── update-profile.ts     # + .test.ts — account.updateProfile's logic, better-auth call injected
    ├── revoke-sessions.ts    # + .test.ts — account.revokeSession / revokeOtherSessions' logic, better-auth calls injected
    ├── delete-account.ts     # + .test.ts — account.deleteAccount's logic, better-auth call injected
    └── forward-set-cookies.ts # + .test.ts — better-auth Set-Cookie → oRPC response
```

## Commands

| Command                                  | Purpose        |
| ---------------------------------------- | -------------- |
| `bun --filter @projects/api dev`         | tsdown --watch |
| `bun --filter @projects/api build`       | tsdown         |
| `bun --filter @projects/api test`        | vitest run     |
| `bun --filter @projects/api check-types` | tsc --build    |

## Conventions

- One router file per feature in `src/routers/`, composed in `src/routers/index.ts`.
- Schemas use **arktype** by default; zod is allowed where ecosystem (better-auth, drizzle) expects it.
- Pure helpers in `src/lib/` co-locate `.test.ts` next to source — keep tests fast (no network, no real DB).
- A procedure sets response headers (cookies) by writing `context.resHeaders`; the server's handlers run oRPC's `ResponseHeadersPlugin`, which merges them in. Call better-auth with `returnHeaders: true` and `forwardSetCookies` when it changes the session.
- Tests don't mock modules (`anti-slop/no-module-mocking`). Put a procedure's logic in `src/lib/` with the better-auth call passed in (see `change-password.ts`, `update-profile.ts`, `revoke-sessions.ts`, `delete-account.ts`); the procedure itself is covered by `apps/server`'s `test-bun/` integration suite.
- Context shape is the single source of truth — don't grow it ad-hoc; thread dependencies through the context.
- This package is imported by both server (mount) and web (typed client). Don't import Node-only or Bun-only APIs here.
