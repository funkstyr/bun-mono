# The API server (Hono + oRPC + Room WebSockets) as one Bun process. Build
# from the repo root, so the workspace packages server depends on are in the
# context:
#
#   docker build -f apps/server/Dockerfile -t projects-server .
#   docker run -p 3001:3000 -v projects-data:/data \
#     -e DATABASE_URL=file:/data/local.db -e BETTER_AUTH_SECRET=... \
#     -e BETTER_AUTH_URL=http://localhost:3001 -e CORS_ORIGIN=http://localhost:3000 \
#     projects-server
#
# Every start applies the pending database migrations to DATABASE_URL first,
# and the container exits non-zero if that fails.

FROM oven/bun:1.4.5 AS builder

WORKDIR /app

COPY . .

# Without install scripts: the root postinstall is `lefthook install`, which
# needs git and has no hooks to set up in an image.
RUN bun install --frozen-lockfile --ignore-scripts

RUN bunx turbo build --filter=server

# tsdown bundles every dependency except @libsql/client (see
# tsdown.config.ts), so that is the one package the runner installs: pinned to
# the version the lockfile resolved.
RUN cd apps/server && mkdir /runtime && bun -e ' \
  const { version } = require("@libsql/client/package.json"); \
  await Bun.write("/runtime/package.json", JSON.stringify({ \
    private: true, dependencies: { "@libsql/client": version } }));'

# Installed on Alpine, so libsql picks its musl native binding.
FROM oven/bun:1.4.5-alpine AS runtime-deps

WORKDIR /app

COPY --from=builder /runtime/package.json ./
# bun installs libsql's glibc binding too, and type-only packages: neither is
# loaded at run time.
RUN bun install --production --ignore-scripts --linker hoisted \
  && rm -rf node_modules/@libsql/*-gnu* node_modules/@types node_modules/undici-types

FROM oven/bun:1.4.5-alpine AS runner

WORKDIR /app/apps/server

ENV NODE_ENV=production
ENV PORT=3000

COPY --from=runtime-deps /app/node_modules /app/node_modules
COPY --from=builder /app/apps/server/dist ./dist
# dist/migrate.mjs reads them from the repo's layout.
COPY --from=builder /app/packages/db/src/migrations /app/packages/db/src/migrations

# The SQLite volume's mount point, owned by the user the server runs as (a new
# named volume takes this folder's owner).
RUN mkdir /data && chown bun:bun /data

USER bun
EXPOSE 3000

CMD ["sh", "-c", "bun dist/migrate.mjs && exec bun dist/index.mjs"]
