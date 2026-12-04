# packages/room-client

The browser's side of a Room: where its socket goes, the PartySocket lifecycle, the connection badge, and the guest Lobby hooks. Shared by `apps/web`, `apps/static`, and the game packages' socket hooks.

## Layout

```
src/
├── room-endpoint.ts       # roomSocketOptions (Bun server or rooms-worker guest), storedGuestSecret, newGuestRoomSlug
├── use-room-socket.ts     # useRoomSocket: socket lifecycle, decoded events, latest snapshot, rejection toasts, send(); `unavailable` after UNAVAILABLE_AFTER (3) failed tries in a row
├── connection-badge.tsx   # <ConnectionBadge>: "Connecting…" / "Live" / "Reconnecting…" / "Unavailable"
├── room-wait-notice.tsx   # <RoomWaitNotice>: a game's waiting line before its first view, or "Can't reach the game server" once unavailable
├── use-open-games.ts      # useOpenGames: the rooms-worker Lobby, polled while the tab is visible
├── use-quick-match.ts     # useQuickMatch: longest-waiting public Room, or a fresh public one; the app navigates
├── open-game-tables.ts    # Pure Open games filter (full Royalty tables)
├── use-room-chat.ts       # useRoomChat (a Room's chat state, fed any socket's events), useChatActions (chat intents over its send), chatRejectionCopy
├── chat-panel.tsx         # <ChatPanel>: timeline, typing indicator and input for a Member (disabled with a reason via `sendBlocked`), a footer for a Spectator
├── chat/                  # Internal: room-events (guards), room-store (TanStack Store fold), keyed-timers, sender-name (display name or a neutral fallback, never an id), message-list, message-input, typing-indicator
└── styles.css             # Tailwind @source for the package (exported as ./styles.css)
```

## Subpath exports

`./room-endpoint`, `./use-room-socket`, `./connection-badge`, `./room-wait-notice`, `./use-open-games`, `./use-quick-match`, `./open-game-tables`, `./use-room-chat`, `./chat-panel`, `./styles.css`.

## Commands

| Command                                          | Purpose        |
| ------------------------------------------------ | -------------- |
| `bun --filter @projects/room-client dev`         | tsdown --watch |
| `bun --filter @projects/room-client build`       | tsdown         |
| `bun --filter @projects/room-client test`        | vitest run     |
| `bun --filter @projects/room-client check-types` | tsc --build    |

## Conventions

- **No game packages.** Depends on `room-protocol`, `core-ui`, `partysocket` and TanStack Store only; games depend on this, never the reverse. Game-specific intents, copy and state live in thin wrappers (`useTicTacToeSocket`, `useRoyaltySocket`, the web chat hook `apps/web/src/components/chat/use-room-socket.ts`).
- **Chat rides any Room's socket.** `useRoomChat` doesn't open a socket: pass its `onEvent` to the socket hook and the socket's `send` to `useChatActions`. The web Chat Room and the Royalty Room page (`@projects/game-shell`, Bun server only) both do.
- **Never reads env or routes.** Apps pass the host as `socketOptionsFor` (a stable, module-level function) and navigate in `useQuickMatch`'s `goToRoom`.
- `useRoomSocket` callbacks (`onEvent`, `rejectionCopy`) are read through `useEffectEvent`, so they needn't be stable; only `slug` and `socketOptionsFor` reopen the socket.
- `react`, `react-dom`, `tailwindcss`, `@tanstack/react-query` are peerDependencies.
- **A refused handshake looks like a drop.** The browser never sees a failed upgrade's HTTP status (the rooms-worker answers 500 with error 1101 once it is over the Workers Free plan's daily limits), so `useRoomSocket` counts closes since the last open: after `UNAVAILABLE_AFTER` in a row the connection is `unavailable`, PartySocket keeps retrying, and the first open sets it back to `open`.
- Socket tests play the server with `@projects/config/fake-websocket`; Lobby tests stub `fetch`.
