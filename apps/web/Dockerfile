# The web app (TanStack Start: SSR + client assets) as one Bun process.
# Build from the repo root, so the workspace packages web depends on are in
# the context:
#
#   docker build -f apps/web/Dockerfile \
#     --build-arg VITE_SERVER_URL=http://localhost:3001 -t projects-web .
#   docker run -p 3000:3000 projects-web
#
# VITE_* values are baked into the bundle at build time, not read at run time.

FROM oven/bun:1.4.5 AS builder

WORKDIR /app

COPY . .

# Without install scripts: the root postinstall is `lefthook install`, which
# needs git and has no hooks to set up in an image.
RUN bun install --frozen-lockfile --ignore-scripts

ARG VITE_SERVER_URL=http://localhost:3000
ARG VITE_ROOM_HOST=
ENV VITE_SERVER_URL=$VITE_SERVER_URL
ENV VITE_ROOM_HOST=$VITE_ROOM_HOST

RUN bunx turbo build --filter=web

# The SSR bundle inlines its dependencies (ssr.noExternal in vite.config.ts),
# so the runner needs no node_modules. It has no native code either, so the
# Alpine base (about 140 MB smaller than -slim) runs it.
FROM oven/bun:1.4.5-alpine AS runner

WORKDIR /app/apps/web

ENV NODE_ENV=production
ENV PORT=3000

COPY --from=builder /app/apps/web/dist ./dist
COPY --from=builder /app/apps/web/server ./server

USER bun
EXPOSE 3000

CMD ["bun", "server/main.ts"]
