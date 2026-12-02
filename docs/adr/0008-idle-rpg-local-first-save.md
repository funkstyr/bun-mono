---
status: accepted
---

# Idle RPG: local-first save on TanStack DB, synced later as a whole-save snapshot

The Idle RPG (`packages/idle-rpg`) stores its save in the browser using **TanStack DB collections** on a local persistence adapter (IndexedDB/localStorage). It ships on `apps/static` with no server. The save is shaped now so a later version can sync it to `apps/server`: it carries a client-generated `saveId` (UUID), a monotonically increasing `revision`, and `lastSettledAt`. Locally the save is split into collections (skills, inventory, active action). **When sync arrives, though, the unit of sync is the whole save, versioned by `revision`**, not individual rows. A revision mismatch is resolved by the player choosing "Keep this device" or "Keep cloud save". See `packages/idle-rpg/CONTEXT.md` for the domain language.

## Considered Options

- **PGlite (+ Drizzle, later ElectricSQL)** — rejected. This was the original brief. It costs about 3 MB of WASM and a cold-start delay to persist a save of a few KB that is mostly key/value and needs no SQL. Its natural sync partner, Electric, needs Postgres on the server, but our server runs libsql (SQLite/Turso), so sync would cross dialects.
- **Browser SQLite (wa-sqlite / sqlite-wasm on OPFS)** — rejected for now. It matches the server's dialect and could share the Drizzle schema, but the state has no relational queries to justify a database engine, and OPFS setup is fiddly. Revisit if the game grows real relational queries (e.g. combat logs, market history).
- **Per-row last-write-wins sync** — rejected. Idle-game state is counters. LWW on `inventory.copper_ore` across two devices silently loses one device's gains or spends, and both devices can credit Offline Progress for the same wall-clock window, doubling it.
- **Append-only ledger of settled batches** — rejected for v1. It merges cleanly across devices, but it still needs a lease so two devices don't both earn offline time, and it's considerably more machinery for a single-player game where "pick a save" is an acceptable conflict UX.
- **Sync from day one (auth + server)** — rejected. It would pull auth and a server into a game whose fun is unproven, and confine it to `apps/web`.

## Consequences

- The package lives in the `apps/static` family (ADR 0006) and needs route shims in both apps, like the other feature packages.
- Because sync is whole-save, the local collections must be serializable together into one snapshot and restorable from one. Nothing may assume per-row server identity.
- This choice also effectively answers the open question in `packages/workout-timer/prototype-tanstack-db/`: TanStack DB is now a real dependency in the repo, so the timer can follow without a new-dependency cost.
- The local Save is sealed against hand edits (a salted hash of the whole-save snapshot; tampered rows roll back to the last sealed copy). This only deters: the salt ships to the client. Once sync exists, the server should treat uploaded snapshots as untrusted and check them for plausibility against its own clock (e.g. XP and Items gained since the last sync bounded by elapsed time × the fastest Action's rate, capped by the Offline Cap).
