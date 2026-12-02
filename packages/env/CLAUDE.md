# packages/env

`@t3-oss/env-core` schemas for environment variables, split by runtime surface.

## Exports

| Export                 | Use from                                      |
| ---------------------- | --------------------------------------------- |
| `@projects/env/server` | `apps/server`, `packages/auth`, `packages/db` |
| `@projects/env/web`    | `apps/web`, `apps/static`                     |
| `@projects/env/native` | Native targets (future)                       |

## Commands

| Command                                  | Purpose        |
| ---------------------------------------- | -------------- |
| `bun --filter @projects/env dev`         | tsdown --watch |
| `bun --filter @projects/env build`       | tsdown         |
| `bun --filter @projects/env check-types` | tsc --build    |

## Conventions

- **Never read `process.env` directly anywhere in the monorepo.** Import the typed schema from this package.
- `server` vars must not leak into web bundles — keep `server.ts`'s schema separate from `web.ts`.
- Web/native vars must be prefixed per the framework's public-var convention (e.g. `VITE_*`).
- Adding a new var: declare it in the appropriate file, document its purpose, and update local `.env*` examples.
