# apps/static

Standalone Vite SPA that hosts the game/timer packages (`royalty`, `tic-tac-toe`, `workout-timer`) without the server-backed auth flow. Deployed as a static bundle (GitHub Pages-style; baseURL `/projects/`).

## Layout

```
src/
├── main.tsx                # Vite entry
├── routeTree.gen.ts        # GENERATED — do not edit
├── index.css               # Tailwind entry: imports each package's styles.css
├── routes/                 # File-based routes (royalty.*, tic-tac-toe.*, timer)
└── components/             # PWA update prompt, header, tic-tac-toe guest-Room host
```

## Commands

| Command                        | Purpose                                                   |
| ------------------------------ | --------------------------------------------------------- |
| `bun --filter static dev`      | Vite dev server                                           |
| `bun --filter static build`    | Production build                                          |
| `bun --filter static serve`    | Preview built bundle (port 4173)                          |
| `bun --filter static test`     | vitest (jsdom): hooks and pure helpers beside their files |
| `bun --filter static coverage` | vitest with v8 coverage (feeds `bun run coverage`)        |

## Gotchas

- **Vite base path is `/projects/`** — Playwright (`apps/e2e`) hits `http://localhost:4173/projects/`. If you change the base, update `apps/e2e/playwright.config.ts` in lockstep.
- `src/routeTree.gen.ts` is generated; never hand-edit.
- **Tests** stub `fetch` (`vi.stubGlobal`) for the rooms-worker and mock `@tanstack/react-router`'s `useNavigate` rather than mounting the router; keep rules like the Open games filter in pure modules (`open-game-tables.ts`) and test those directly.
- This app deliberately has **no auth/server dependency** — game routes share the same components as `apps/web` but render standalone. If a route needs auth, it belongs in `apps/web`.
- **Online tic-tac-toe and Royalty** (`/tic-tac-toe/m/*`, `/royalty/m/*`) play guest Rooms on the Cloudflare `apps/rooms-worker`, set at build time by `VITE_ROOM_HOST` (the Pages workflow reads the `VITE_ROOM_HOST` repo variable). Unset, those routes say online play isn't available and the solo page hides its link.
- PWA service worker via `vite-plugin-pwa`; bump version in `vite.config.ts` when shipping cache-busting changes.
