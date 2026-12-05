# packages/game-shell

The game pages and app chrome `apps/web` and `apps/static` share, so neither keeps its own copy of the game routes. Each app keeps thin `createFileRoute` files that hand a page its search, params and **Room backend** (and, in `apps/web`, the sign-in gate).

## Layout

```
src/
├── room-backend.ts           # RoomBackend seam: guestRoomBackend (rooms-worker + Lobby), serverRoomBackend (Bun server, no Lobby)
├── room-search.ts            # validateRoomSearch: `?visibility=public` on Room pages
├── tic-tac-toe-search.ts     # validateTicTacToeSearch: `?difficulty`
├── timer-search.ts           # validateTimerSearch: `?view&kind&id`
├── use-document-title.ts     # useDocumentTitle: titles the tab, restores on leave
├── open-room-page.tsx        # OpenRoomPage: open a Room; with a Lobby, Quick match first, then Open a private/public Room, Room options (Visibility), Open games
├── tic-tac-toe-room-page.tsx # TicTacToeRoomPage: a live tic-tac-toe Room
├── royalty-room-page.tsx     # RoyaltyRoomPage: a live Royalty table
├── use-next-room.ts          # useNextRoom: Play again (open a Room on the backend, send it, follow `room.next`), Join the next game (unexported)
├── tic-tac-toe-page.tsx      # TicTacToePage: vs the bot, link to online play when there's a backend
├── royalty-page.tsx          # RoyaltyPage: vs three bots, link to online play when there's a backend
├── timer-page.tsx            # TimerPage: workout timer, screen kept in the URL
├── idle-page.tsx             # IdlePage: idle RPG (client-only)
├── app-shell.tsx             # AppShell({ nav }): skip link, theme, site header over main, toaster, ui-sdk agent; hands game headers the site nav
├── nav-header.tsx            # NavHeader({ home, links, trailing }): primary nav (current page underlined), theme toggle (unexported)
├── nav-menu.tsx              # NavMenu: the sections (and `home`, for a game header) as a menu below `sm` (unexported)
├── projects-grid.tsx         # ProjectsGrid: the home-page launcher, one card per game or tool
├── launcher/                 # project-card.tsx, project-art.tsx (ProjectsGrid's cards and SVG art)
├── rooms-unavailable.tsx     # "Online play isn't available here" (unexported)
├── game-routes.ts            # Room page paths both apps mount (unexported)
├── lobby/                    # open-games.tsx, room-options.tsx (Visibility disclosure), visibility-selector.tsx, open-room-label.ts
├── testing/                  # renderInRouter: a page in an in-memory router (tests only)
└── styles.css                # Tailwind @source for the package; hides the site header below 640px on a game page (exported as ./styles.css)
```

## Subpath exports

`./app-shell`, `./room-backend`, `./room-search`, `./open-room-page`, `./tic-tac-toe-room-page`, `./royalty-room-page`, `./tic-tac-toe-page`, `./tic-tac-toe-search`, `./royalty-page`, `./timer-page`, `./timer-search`, `./idle-page`, `./projects-grid`, `./use-document-title`, `./styles.css`.

## Commands

| Command                                         | Purpose        |
| ----------------------------------------------- | -------------- |
| `bun --filter @projects/game-shell dev`         | tsdown --watch |
| `bun --filter @projects/game-shell build`       | tsdown         |
| `bun --filter @projects/game-shell test`        | vitest run     |
| `bun --filter @projects/game-shell check-types` | tsc --build    |

## Conventions

- **One header bar on a phone's game pages.** `AppShell` takes the site's `nav` (home, sections, the app's `trailing` controls) and renders `NavHeader`; it also provides core-ui's `SiteNavProvider` (the sections menu with home, and the theme toggle) to the page. Every game page renders core-ui's `GameHeader` (Royalty and tic-tac-toe inside their packages; Idle RPG and the timer from `IdlePage` / `TimerPage`), and below 640px `styles.css` hides the `[data-site-header]` while a `[data-game-header]` is on the page. The app's `trailing` controls (web's user menu) aren't in that bar.
- **Never reads env or app code.** Apps build their `RoomBackend` (from `VITE_ROOM_HOST`, or the web app's oRPC client) and pass it in; `undefined` means the build has no online play.
- **`chat` marks a backend whose game Rooms carry chat, and who sends it**: `"members"` on the Bun server, `"seated"` for guest Rooms (only a guest holding a Seat). `RoyaltyRoomPage` then shows the Room's chat (`@projects/room-client/chat-panel`) beside the Table, under the play log, on the same socket. For `"seated"` the Table says who the guest is (a guest Room sends no Room snapshot), and a guest without a Seat gets the input disabled with "Take a Seat to chat". Tic-tac-toe pages show no chat.
- **`lobby` undefined hides Lobby UI.** Visibility, Quick match and Open games only render when the backend has a Lobby (guest Rooms). The Bun server has none yet.
- `socketOptionsFor(kind, visibility)` returns the same function for the same arguments, so Room sockets only reopen on a new slug. Apps create their backend once, at module level.
- Pages navigate by the paths in `game-routes.ts`, which both apps mount. The package has no registered router, so `Link`/`navigate` targets aren't type-checked here: change a path in both apps and here together.
- **Watch mode (`/royalty/watch`) is not here.** It's dev-only: each app's route lazy-imports `@projects/royalty/royalty-watch` under `import.meta.env.DEV`, so production bundles drop it and the sim.
- Page tests render through `testing/render-in-router.tsx` and assert on `router.state.location`; Room sockets are played with `@projects/config/fake-websocket`, the Lobby with a stubbed `fetch`.
- `react`, `react-dom`, `tailwindcss`, `lucide-react`, `@tanstack/react-query`, `@tanstack/react-router` are peerDependencies.
