# packages/room-client

The browser's side of a Room: where its socket goes, the PartySocket lifecycle, the connection badge, and the guest Lobby hooks. Shared by `apps/web`, `apps/static`, and the game packages' socket hooks.

## Layout

```
src/
├── room-endpoint.ts       # roomSocketOptions (Bun server or rooms-worker guest), storedGuestSecret, newGuestRoomSlug
├── use-room-socket.ts     # useRoomSocket: socket lifecycle, decoded events, latest snapshot, rejection toasts, send()
├── connection-badge.tsx   # <ConnectionBadge>: "Connecting…" / "Live" / "Reconnecting…"
├── use-open-games.ts      # useOpenGames: the rooms-worker Lobby, polled while the tab is visible
├── use-quick-match.ts     # useQuickMatch: longest-waiting public Room, or a fresh public one; the app navigates
├── open-game-tables.ts    # Pure Open games filter (full Royalty tables)
└── styles.css             # Tailwind @source for the package (exported as ./styles.css)
```

## Subpath exports

`./room-endpoint`, `./use-room-socket`, `./connection-badge`, `./use-open-games`, `./use-quick-match`, `./open-game-tables`, `./styles.css`.

## Commands

| Command                                          | Purpose        |
| ------------------------------------------------ | -------------- |
| `bun --filter @projects/room-client dev`         | tsdown --watch |
| `bun --filter @projects/room-client build`       | tsdown         |
| `bun --filter @projects/room-client test`        | vitest run     |
| `bun --filter @projects/room-client check-types` | tsc --build    |

## Conventions

- **No game packages.** Depends on `room-protocol`, `core-ui` and `partysocket` only; games depend on this, never the reverse. Game-specific intents, copy and state live in thin wrappers (`useTicTacToeSocket`, `useRoyaltySocket`, the web chat hook `apps/web/src/components/chat/use-room-socket.ts`).
- **Never reads env or routes.** Apps pass the host as `socketOptionsFor` (a stable, module-level function) and navigate in `useQuickMatch`'s `goToRoom`.
- `useRoomSocket` callbacks (`onEvent`, `rejectionCopy`) are read through `useEffectEvent`, so they needn't be stable; only `slug` and `socketOptionsFor` reopen the socket.
- `react`, `react-dom`, `tailwindcss`, `@tanstack/react-query` are peerDependencies.
- Socket tests play the server with `@projects/config/fake-websocket`; Lobby tests stub `fetch`.
