---
status: accepted
---

# Per-PR Previews on Cloudflare Workers Previews

A branch or pull request can be hosted as a temporary **Preview**: the static site (`apps/static`) and, from #162, the rooms-worker, each running as a [Cloudflare Workers Preview](https://developers.cloudflare.com/workers/previews/) named after the PR (`pr-<N>`) or branch (`br-<sanitized>`, see `scripts/preview-name.ts`). The static site's Previews run on a new Worker, `projects-static` (`apps/static/wrangler.jsonc`). It is assets-only and is only ever deployed with `wrangler preview`, never `wrangler deploy`. Production doesn't change: the site stays on GitHub Pages (ADR-0006), and the rooms-worker keeps deploying from `main` (ADR-0010). `bun preview` / `bun preview:delete` handle a developer's branch; the Preview workflow (#163) handles pull requests on request. The PRD is #157.

This supplements ADR-0006 and ADR-0010; it supersedes neither.

## Why

- **GitHub Pages serves one site per repo**, so it can't host a copy per branch. Moving production off Pages to get previews would be a bigger change than this needs.
- **The rooms-worker is already on Cloudflare.** Workers Previews give each Preview its own Durable Object namespace and storage, deleted along with the Preview. That isolates a Preview's Rooms and Lobby from production and from other Previews without extra code.
- **It fits the Workers Free plan**: 100 Previews per Worker, with the least recently deployed one evicted past that.

## Considered Options

- **Version URLs** (`wrangler versions upload --preview-alias`) — rejected: they run against production bindings, so a Preview's Rooms would share production's Durable Objects.
- **Wrangler environments per PR** (`--env pr-123`) — rejected: each is a separate persistent Worker that must be created and torn down, and that has no isolation Previews don't already give.
- **Cloudflare Pages or Vercel preview deployments for the static site** — rejected: they would add a second platform and account, while the rooms-worker Previews have to be on Cloudflare anyway.
- **Moving production static to the `projects-static` Worker** — deferred. ADR-0006's reasons still hold, and Previews don't need it.

## Consequences

- **The static site's base path is a build setting** (`VITE_BASE_PATH`, default `/projects/`). Vite's base, the router's basepath, the Pages 404 redirect and the PWA scope all follow it. A Preview builds with `/`.
- **Preview URLs are public**, like the production site. workers.dev sends `X-Robots-Tag: noindex`.
- **Bindings that aren't Durable Objects are shared with production unless the `previews` block names other resources**, and vars aren't inherited. The rooms-worker's Previews write Game archives to `royalty-games-preview` and play analytics to `royalty_play_preview` (#162).
- **Each rooms-worker Preview accepts only its own static Preview's origin.** It's deployed with `--var ALLOWED_ORIGINS:<that URL>`, and the config's default is empty, so it refuses everything. A wildcard covering every Preview site was considered and rejected, because it would let one PR's site open another PR's Rooms.
- **Previews are opt-in, not one per PR.** The `preview` label deploys a PR, and it redeploys on every push while the label is on. A manual workflow run deploys any branch once. Most PRs need no hosted check, so deploying every one would spend CI time and Preview slots (100 per Worker on the Free plan) for nothing.
- **Previews don't expire on their own**: whatever creates them must delete them (`bun preview:delete`, the PR workflow on close).
- **Running `bun preview` needs** `CLOUDFLARE_WORKERS_SUBDOMAIN` and a Cloudflare login (`wrangler login`, or an API token as in CI).
