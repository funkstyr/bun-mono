# packages/royalty

Royalty card-game: pure engine + React UI + bot + persistence. Consumed by `apps/web` and `apps/static` via subpath exports.

## Layout

```
src/
├── engine.ts, engine.test.ts             # Pure game engine
├── scoring.ts, scoring.test.ts           # Pure scoring
├── bot.ts                                # AI opponent
├── use-game.ts, use-game.test.ts         # React hook bridging engine ↔ UI: state, human moves, wiring
├── use-game-helpers.ts                   # HookState, PassEvent, new sessions
├── bot-pacing.ts                         # Pure: nextBotStep(session) → { delay, advance }: bot moves, scoring (Watch; a Player's Next game), closing tribute
├── session-moves.ts                      # Pure: restartSession, endSession
├── storage.ts, storage.test.ts           # Persistence: TanStack DB collections (lifetime, Session in progress) via @projects/local-store
├── session-codec.ts                      # Session ↔ stored JSON (Set ↔ array) + arktype Session schema
├── legacy-storage.ts                     # Reads the pre-collections royalty:v1 blob for the one-time migration
├── lifetime.ts                           # LifetimeBlob, RoleCounts and their empty values (storage and legacy-storage both read them)
├── royalty-app.tsx, royalty-watch.tsx    # App shells (subpath-exported)
├── table-layout.tsx                      # TableFrame (page padding + the @container) and TableLayout (strip, Table, dock, aside) for solo, Rooms and Watch; TableStrip (three Seats beside yours, four for a Spectator):
│                                         #   below 640px of game area the dock (hand, Pass/Play) is pinned to the bottom; `landscape-phone:` (styles.css) splits it in two
├── royalty-header.tsx                    # RoyaltyHeader: core-ui's GameHeader with Rules first in the Game actions (solo adds Restart, End session)
├── royalty-room.tsx                      # Multiplayer shell: renders a server Table, seat/lobby controls, your hand or the tribute panel; `chat` (lines + panel) goes under the play log wide, in the Log/Chat sheet on a phone
├── use-royalty-socket.ts                 # Room socket hook (on `@projects/room-client`): latest Table + claim/release/start/play/pass/ask/giveBack/closeRoom/playAgain, `send` and extras for the Room's chat
├── table-fill.tsx                        # Open games: four seat icons shaded per human Player + "N waiting"
├── room/seat-controls.tsx                # Take a seat / join or leave the queue / deal the first Game (Leave seat is in the Game actions)
├── room/room-header.tsx                  # RoomHeader: Game N + connection; Game actions: Rules, the host's Close Room (confirmed), a seated Player's Leave seat
├── room/room-tribute.ts                  # roomTributeView: a Room Table's tribute as the tribute panel draws it
├── room/room-results.tsx                 # A Room's results sheet: open while the Game stands decided, countdown to the next deal, closed by the deal or early
├── room/results-view.ts                  # Pure: nextDealExpected (a Player seated or queued, so the Room deals again)
├── results/                              # End of a Game: results.ts (pure: places in order, next-Tribute line, celebration, countdown),
│                                         #   results-sheet (the Sheet: places, line, King confetti / Queen sparkle), next-deal-countdown,
│                                         #   solo-results (Next game; closed, Next game + Results on the Table)
├── room/close-room-dialog.tsx            # The host's Close Room confirmation; room/closed-room.tsx: the session summary after, with the host's Play again or Join the next game
├── seat-occupancy.ts                     # Pure Seats + queue (cap 8) + Rotation: claimSeat, releaseSeat, seatAtDeal, protectedGames
├── engine.invariants.test.ts             # Whole Games (bots, random players, garbage input): every accepted move is legal
├── play-log.tsx, session-summary-sheet.tsx,
│   top-hand.tsx, rules-modal.tsx         # Rules: a Sheet below 640px, a Dialog wider; the session summary: a Sheet
├── royalty-agent.test.tsx                # ui-sdk agent plays a turn, reads the table
├── _test-utils.ts                        # seedMathRandom: seeded deals, so tests (and coverage) match every run
├── styles.css                            # Tailwind @source for the package (exported as ./styles.css); the `landscape-phone` variant
├── room.ts                               # royaltyRoomKind: the Royalty Room kind's RoomKindModule (server-safe, exported as ./room)
├── room-signals.ts                       # RoyaltySignal + royaltySignals(before, after) + isRoyaltySignal: play analytics signals
├── game-archive.ts                       # GameArchive (v2: + the tribute it was dealt after; v1 still reads): one finished Game, its arktype
│                                         #   validator, archivedDeal (its starting hands) + archivePath (YYYY/MM/DD/<slug>-<game>.json)
├── room-kind/                            # Server-side Room kind: reducer (intent dispatch, deal, replay, seed redaction), types,
│                                         #   play-log, moves, seating, tribute (ask/return/finish + replay), table (per-recipient
│                                         #   snapshot), session-tally (titles per Player, for the summary),
│                                         #   bot-driver, metrics (OTel),
│                                         #   plus test harnesses (_table-harness, _room-test-utils, _metrics-test-utils)
├── log-sheet/                            # Below 640px: log-chat-sheet (the ticker at the top of the dock + the non-modal Log | Chat Sheet resting on the dock;
│                                         #   newest 20 entries + Show all), ticker.ts (pure: log line, newest feed, unread count), use-log-sheet,
│                                         #   use-dock-inset (`--dock-inset`: where the sheet's viewport ends, so it never covers the dock)
├── motion/                               # Turn and play motion: play-motion.ts (pure: playMotion(prev, next) → a play or a won Trick,
│                                         #   motionNames: which cards/Seats carry a view-transition-name before and after), table-moments
│                                         #   (solo and Room Tables → TableMoment), use-play-motion (draws the Table a frame late inside a
│                                         #   `royalty-play` view transition), transform-only (group animations → transform alone),
│                                         #   use-staged-transition (the frame-late drawing both motions share), tribute-motion + use-tribute-motion
│                                         #   (a Tribute hit: the card flies from the target's Seat to the asker's)
├── vibrate/                              # Opt-in Vibrate: vibration-cue.ts (pure: vibrationCue(prev, next, viewer) → your-turn | game-end, solo and
│                                         #   Room TurnMoments), vibrate.ts (buzz, deviceVibrate, canVibrate), vibrate-pref (the `royalty:prefs` row,
│                                         #   off by default; useVibratePref), use-vibration-cues, vibrate-setting (the Game actions switch)
├── seat/                                 # human-seat, opponent-seat, seat-badge, seat-utils (SEAT_NAME: North/East/South/West);
│                                         #   play-label (pure: the Play button names the selection's Hand type, "Play doubles")
├── tribute/                              # tribute-panel (on the Table: banner, the 52-card grid at 640px+, ask-history), tribute-status (the banner),
│                                         #   tribute-dock (your hand as a fan; a phone's ask-picker, rank then suit; return-selector: Return N from the fan),
│                                         #   tribute-banner (pure: the tribute in words, the latest ask's hit or miss), use-last-tribute-step;
│                                         #   tribute-moves (human ask/return, TributeView); tribute-bundle (pure: TributeBundle, the active tribute,
│                                         #   effective hands, tributeHands: every Seat's next-Game cards so far; solo and Rooms)
├── strategy/                             # easy, hard bot strategies (hard's scoring reads its knobs from tuning.ts); quick-plays (the human seat's one-tap plays)
└── card/
    ├── hand-listbox.tsx, card-face.tsx, card-grid.tsx, card-labels.ts
    ├── ask-state.ts                      # Pure: what a Tribute asker knows of a card (received, missed, held, open); the grid and the picker
    ├── fan-layout.ts                     # Pure: fanLayout (each card's offset and row: one overlapping row, two when one can't keep ≥24px strips; rank-group gaps), rankGroups
    └── use-row-width.ts                  # useRowWidth: a row's width (ResizeObserver), for the fan
```

## Subpath exports

`./engine`, `./bot`, `./seat-occupancy`, `./use-game`, `./royalty-app`, `./royalty-watch`, `./royalty-room`, `./table-fill`, `./use-royalty-socket`, `./room`, `./room-signals`, `./game-archive`, `./styles.css`. `./engine`, `./bot` and `./seat-occupancy` are pure. `./room`, `./room-signals` and `./game-archive` are the Royalty Room kind and run on the server (registered by `apps/server` and `apps/rooms-worker`): nothing reachable from them may import React, the DOM or `src/` UI files, and `src/room-kind/` stays I/O-free (the rooms-worker bundles it into workerd). `oxlint.config.ts` enforces the import side: React, UI packages and hooks are lint errors in these files, `engine.ts`, `bot.ts` and `seat-occupancy.ts`. Consumers import via the subpath, not the package root.

## Commands

| Command                                      | Purpose        |
| -------------------------------------------- | -------------- |
| `bun --filter @projects/royalty dev`         | tsdown --watch |
| `bun --filter @projects/royalty build`       | tsdown         |
| `bun --filter @projects/royalty test`        | vitest run     |
| `bun --filter @projects/royalty check-types` | tsc --build    |

## Conventions

- **`applyPlay` is the rules gate.** It reclassifies the played cards and refuses a Hand whose declared type doesn't match, cards not held, one that doesn't beat the top, a pass on a lead, or a move out of turn. Every caller (solo hook, bots, Room reducer, event replay) goes through it, so never apply a move any other way.
- **Engine is pure** — no React, no DOM, no I/O. Tests must run without jsdom.
- **Saves follow ADR 0008** via `@projects/local-store`: `royalty:lifetime` (the `lifetime` row) and `royalty:session` (the `current` row, absent between Sessions), arktype-checked on load: a Session that fails `sessionSchema` loads as none, lifetime is kept. On first load `createRoyaltyStore` moves the old `royalty:v1` blob in (schemaVersion 1 only, as before) and removes it. A change to `GameState`/`SessionBlob` needs `session-codec.ts`'s schema updated, or saved Sessions stop loading.
- **React glue lives in hooks** (`use-game.ts`) — UI components stay dumb.
- **Card primitives** in `src/card/` are reusable across games — extend rather than fork.
- `react`, `react-dom`, `tailwindcss` are peerDependencies.
- **Agent-operable UI (ui-sdk via `@projects/core-ui`).** A hand you pick from is a multiple `HandListbox` (values are `cardKey`s; unplayable cards are disabled options). Its visible label carries the turn and the hand to beat, so the listbox name is the game state an agent needs. Opponent card counts and tribute progress are `Meter`s named with the seat's state. The results ("Game over") and the session summary are Sheets (dialogs with those names), so an agent reads their text. Labels must not be word-subsets of each other: the Play button names the selection's Hand type ("Play single", "Play doubles"), and "Play cards" with no Hand selected, never just "Play" (a word-subset of "Play log"). Update `apps/e2e/tests/royalty` when a control is renamed. Rules, Restart, End session, Close Room and Leave seat are Game actions (⋯ in the header: menu items, or buttons in a sheet below 640px); specs reach them through `apps/e2e/tests/game-actions.ts`. A host page adds its own through `RoyaltyApp`'s `actions` (after End session): game-shell's solo page passes Play with friends online where the app has a Room backend, and hides its link under the Table below 640px of game area.
- **Your hand is a fan** (`HandListbox` with `fan`): one overlapping row laid out by `fanLayout`, cards placed and lifted (12px when selected) by `transform` on the motion tokens. Each card shows a strip of at least 24×44; a hand too big for that in one row (the King's 15 mid-Tribute at 375px) takes two, split between rank groups, a deliberate exception to the 44px rule (WCAG 2.5.8); every other control stays 44px. A Tribute return is picked from the same fan ("Return N").
- **Turn and play motion** (`motion/`, CSS in `styles.css`, all on core-ui's motion tokens, only `transform` and `opacity`). The Seat to play has a ring at every width and a pulse (`royalty-turn-pulse`; invisible at 0ms, so reduced motion keeps just the ring); your turn pops Pass/Play and "Your turn" in (`royalty-turn-in`); an empty Table's "No play yet" rises in on a new lead. A play or a won Trick is a `royalty-play` view transition (a won Trick also `royalty-trick-won`): `usePlayMotion` keeps the game state current and only draws the Table a frame late, with the moving parts named (`card-<key>` in your fan → on the Table; `seat-<n>` on a Seat's card stack ↔ the Table's row). Names exist only while a motion runs, so they stay unique. The page itself isn't snapshotted and the overlay lets taps through, so nothing waits on it. No transition without the API, under reduced motion, while the Log/Chat sheet is open, or across a deal or a Game's end. Wire a new Table view through `usePlayMotion` and pass its `names` down. A Tribute hit runs the same way (`useTributeMotion`, chained after `usePlayMotion` in a Room): the card is named `card-<key>` on the target's Seat stack (or your fan) before and the asker's after; a miss shakes the newest miss (`royalty-tribute-miss`).
- **Phone layout is a container query.** Below 640px of game area (`@max-[40rem]:` under `TableFrame`'s `@container`, never a viewport breakpoint) the Table is exactly one screen, and nothing may make the page taller (`TableFrame` drops its bottom padding; a phone spec asserts no vertical scroll, solo, in a Tribute and in a Room): the strip of the other Seats, the top Hand filling the middle, and the dock pinned to the bottom (the hand's label is the status line; Pass/Play under it; a Room's seat controls, Take a seat included, above it). Watch has no Seat, so its dock is the ticker alone (Restart is a Game action). Wider, the dock's wrapper is `display: contents`, so the 640px+ layout keeps today's markup; items that sit elsewhere there use `@min-[40rem]:order-*`. A phone on its side (`landscape-phone:`) puts the Table left and the dock right.
- **Play log and chat on a phone** are the Log/Chat sheet (`log-sheet/`), opened from the ticker at the top of the dock; the side panels (`TableAside`) hide below 640px. The sheet isn't modal (no focus trap; focus moves in on open and back to the ticker on close): a press on the Table or Escape (from inside it) or a swipe down closes it, a press on the dock doesn't, so Pass/Play work while it's open. Chat shows only where the Room passes `chat` (signed-in Rooms; guest Rooms while `GUEST_ROOM_CHAT` is on). Others' messages stay unread until the Chat tab shows them.
- **Vibrate** (`vibrate/`) is off by default and saved per device in its own key, `royalty:prefs` (one `device` row, `{ vibrate }`), so Session and lifetime saves keep their shape. When on, `useVibrationCues` buzzes (`navigator.vibrate`) when the turn becomes yours and when a Game ends, following the game state (not the drawn Table) and only on a change, so a reload mid-turn stays quiet; never for a Spectator. The switch shows only on a coarse pointer whose browser has `navigator.vibrate` (Android): iOS and desktop get none. A call before the page's first tap is skipped, as browsers ignore it. Tests inject the vibrate function.
- Domain language (rounds, hands, royalty) lives in this package's `CONTEXT.md` — keep terminology aligned.
