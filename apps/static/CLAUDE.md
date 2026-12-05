# apps/static

Standalone Vite SPA that hosts the game/timer packages (`royalty`, `tic-tac-toe`, `workout-timer`) without the server-backed auth flow. Deployed as a static bundle on GitHub Pages (baseURL `/projects/`); branches and PRs can also be hosted as Previews on the `projects-static` Worker (ADR-0011).

## Layout

```
src/
├── main.tsx                # Vite entry
├── routeTree.gen.ts        # GENERATED — do not edit
├── index.css               # Tailwind entry: imports each package's styles.css
├── routes/                 # Thin file routes around @projects/game-shell pages; __root wires AppShell + NavHeader
└── components/             # PWA update prompt, room-backend.ts (guest RoomBackend or undefined)
```

## Commands

| Command                                         | Purpose                                                                                  |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `bun --filter static dev`                       | Vite dev server                                                                          |
| `bun --filter static build`                     | Production build                                                                         |
| `bun --filter static serve`                     | Preview built bundle (port 4173)                                                         |
| `bun --filter static preview:deploy --name <n>` | `wrangler preview` of `dist/` (use root `bun preview`, which builds with base `/` first) |
| `bun --filter static preview:delete --name <n>` | Delete that Preview                                                                      |

## Gotchas

- **Vite base path comes from `VITE_BASE_PATH`, default `/projects/`.** Vite's `base`, the router `basepath` (`import.meta.env.BASE_URL`), the Pages 404 redirect and the PWA `scope`/`start_url` all follow it; a Preview builds with `/`. Playwright (`apps/e2e`) hits `http://localhost:4173/projects/` (its own port in a git worktree; see `apps/e2e/CLAUDE.md`). If you change the default, update `apps/e2e/playwright.config.ts` in lockstep. Asset hrefs in `index.html` are root-relative (`/favicon.png`) so Vite rewrites them against the base; a `./` href resolves against the current route and 404s on deep routes.
- **`wrangler.jsonc` is the Preview-only Worker `projects-static`** (assets from `dist/`, SPA not-found handling). Deploy it only with `wrangler preview` via root `bun preview` / `bun preview:delete`, never `wrangler deploy`: production is GitHub Pages.
- `src/routeTree.gen.ts` is generated; never hand-edit.
- **Game pages live in `@projects/game-shell`** (shared with `apps/web`), Lobby UI included; Lobby logic is in `@projects/room-client`. Route files only pass search, params and `roomBackend`.
- **`/royalty/watch` is dev-only**: the route lazy-imports Watch mode under `import.meta.env.DEV` and is Not Found in production builds (the sim never reaches `dist/`). The home page's Watch link is dev-only too.
- This app deliberately has **no auth/server dependency** — game routes share the same components as `apps/web` but render standalone. If a route needs auth, it belongs in `apps/web`.
- **Online tic-tac-toe and Royalty** (`/tic-tac-toe/m/*`, `/royalty/m/*`) play guest Rooms on the Cloudflare `apps/rooms-worker`, set at build time by `VITE_ROOM_HOST` (the Pages workflow reads the `VITE_ROOM_HOST` repo variable; `bun preview` sets it to the matching rooms-worker Preview). Unset, those routes say online play isn't available and the solo page hides its link.
- **Runs on TanStack Redact, not React**: `redact()` in `vite.config.ts` swaps `react`/`react-dom` at build time (ADR-0012). Vitest still runs on React, so only `apps/e2e` covers the shipped runtime.
- PWA service worker via `vite-plugin-pwa`; bump version in `vite.config.ts` when shipping cache-busting changes.
- **"Ready to use offline."** (`components/pwa-update.tsx`) shows once per install (the `pwa:offline-ready-shown` localStorage flag, since `offlineReady` fires again for a later service worker) and is dismissed after 4s outright: ui-sdk pauses a toast's own timer while the pointer rests on it or the window is inactive. On a phone core-ui's `Toaster` puts it at the top, clear of a game's hand. "New version available." stays until dismissed.
