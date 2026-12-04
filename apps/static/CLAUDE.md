# apps/static

Standalone Vite SPA that hosts the game/timer packages (`royalty`, `tic-tac-toe`, `workout-timer`) without the server-backed auth flow. Deployed as a static bundle (GitHub Pages-style; baseURL `/projects/`).

## Layout

```
src/
├── main.tsx                # Vite entry
├── routeTree.gen.ts        # GENERATED — do not edit
├── index.css               # Tailwind entry: imports each package's styles.css
├── routes/                 # Thin file routes around @projects/game-shell pages; __root wires AppShell + NavHeader
└── components/             # PWA update prompt, project cards/art, room-backend.ts (guest RoomBackend or undefined)
```

## Commands

| Command                     | Purpose                          |
| --------------------------- | -------------------------------- |
| `bun --filter static dev`   | Vite dev server                  |
| `bun --filter static build` | Production build                 |
| `bun --filter static serve` | Preview built bundle (port 4173) |

## Gotchas

- **Vite base path is `/projects/`** — Playwright (`apps/e2e`) hits `http://localhost:4173/projects/`. If you change the base, update `apps/e2e/playwright.config.ts` in lockstep.
- `src/routeTree.gen.ts` is generated; never hand-edit.
- **Game pages live in `@projects/game-shell`** (shared with `apps/web`), Lobby UI included; Lobby logic is in `@projects/room-client`. Route files only pass search, params and `roomBackend`.
- **`/royalty/watch` is dev-only**: the route lazy-imports Watch mode under `import.meta.env.DEV` and is Not Found in production builds (the sim never reaches `dist/`). The home page's Watch link is dev-only too.
- This app deliberately has **no auth/server dependency** — game routes share the same components as `apps/web` but render standalone. If a route needs auth, it belongs in `apps/web`.
- **Online tic-tac-toe and Royalty** (`/tic-tac-toe/m/*`, `/royalty/m/*`) play guest Rooms on the Cloudflare `apps/rooms-worker`, set at build time by `VITE_ROOM_HOST` (the Pages workflow reads the `VITE_ROOM_HOST` repo variable). Unset, those routes say online play isn't available and the solo page hides its link.
- PWA service worker via `vite-plugin-pwa`; bump version in `vite.config.ts` when shipping cache-busting changes.
