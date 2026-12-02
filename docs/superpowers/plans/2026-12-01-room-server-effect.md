# room-server: first Effect v4 slices — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace three hand-rolled concurrency/time mechanisms in `packages/room-server` with Effect v4 primitives — the TTL sweeper (`Schedule` + `Fiber`), the per-connection auth revalidation cache (`Cache` + typed errors + `Clock`), and the actor's admission chain / rehydrate single-flight (`Semaphore`) — without changing the package's public Promise-based API.

**Architecture:** Effect is used _inside_ room-server only. Every exported function keeps its current signature; effects are run at the module edge with `Effect.runPromise` / `Effect.runFork` / `Effect.runSync`. The actor's injected `now: () => number` stays the single time source and is bridged into Effect as a `Clock`, so all existing actor tests keep driving time the way they do today. New Effect-level units are tested with `@effect/vitest` (`it.effect`) and `TestClock`.

**Tech Stack:** Bun 1.4.5, TypeScript 7 (`tsc --build`), vitest 5, `effect@^4.1.7`, `@effect/vitest@^4.1.7` (peer `vitest >=5 <6` — verified), drizzle + libsql temp DBs in tests.

**Spec:** The Effect v4 audit in this session — "Strong fits §1, steps 1–3": (1) TTL sweeper via Schedule/Scope, (2) `AuthRevalidationCache` + fail-open via Cache/typed errors/TestClock, (3) `RoomActor` admission chain + rehydrate single-flight via Semaphore. Public room-server API stays Promise-based; `apps/server` and `packages/api` are not touched.

## Global Constraints

- Branch: `feat/room-server-effect` (already created off `main`).
- Versions go in the root `package.json` `workspaces.catalog`: `"effect": "^4.1.7"`, `"@effect/vitest": "^4.1.7"`; packages reference `"catalog:"`.
- No barrel imports (house style): `import * as Effect from "effect/Effect"`, `"effect/Semaphore"`, `"effect/Cache"`, `"effect/Clock"`, `"effect/Context"`, `"effect/Data"`, `"effect/Exit"`, `"effect/Fiber"`, `"effect/Schedule"`, `"effect/testing/TestClock"`; `import { it } from "@effect/vitest"`. Not `from "effect"`.
- Exported signatures of `startTtlSweeper`, `RoomActor` (constructor + public methods), `AuthRevalidator`, `Connection` are unchanged. `apps/server/src/index.ts` must compile untouched.
- `RoomActorDeps.now` remains the actor's time source. Tests never sleep in real time.
- Tuning constants stay code constants: `AUTH_REVALIDATE_TTL_MS = 60_000`, `TTL_MS`, `SWEEP_INTERVAL_MS` unchanged.
- Effect's v4 `Equal` is structural for plain objects — never use a `Connection` (mutable, function-bearing) as a `Cache` key; key by `connectionId`.
- `room-actor.ts` is already 781 lines (over the 400 house limit): net line count must not grow. A split is out of scope for this plan.
- Done = `bun check` green (the Stop hook also runs the gate).

## Review Focus

1. **Overlapping sweeps** — a sweep that takes longer than the interval must not start a second concurrent sweep of the same actors (new behaviour: `spaced` waits after completion; `setInterval` didn't). Test in Task 1.
2. **Auth DB hiccup** — a rejected session lookup must leave the Member acting (fail-open) _and_ not be cached, so the next intent re-checks. Test in Task 2.
3. **Concurrent intents on one connection** — two intents arriving while the cached entry is stale must trigger one session lookup, not two. Test in Task 2.
4. **Failed admission** — a DB error inside one admission must not wedge every later admission (the permit is released on failure). Test in Task 3.
5. **Failed rehydrate** — a rehydrate failure must be retried on the next attach, not cached forever (this is why `Effect.cached`/`Deferred` are _not_ used: both memoise failure). Test in Task 3.

---

### Task 1: Add Effect + rewrite the TTL sweeper

**Files:**

- Modify: `package.json` (root catalog), `packages/room-server/package.json`
- Modify: `packages/room-server/src/ttl.ts`
- Modify: `packages/room-server/src/ttl.test.ts`
- Modify: `packages/room-server/CLAUDE.md` (Conventions)

**Interfaces:**

- Produces:
  - `export class SweepFailed extends Data.TaggedError("SweepFailed")<{ readonly cause: unknown }> {}` (in `ttl.ts`)
  - `export function sweepLoop(iter: () => Iterable<TtlSweepTarget>, intervalMs: number, onError: (cause: unknown) => void): Effect.Effect<never>`
  - `startTtlSweeper(iter, intervalMs = SWEEP_INTERVAL_MS, onError = console.error-default): SweeperHandle` — signature unchanged.

- [ ] **Step 1: Add dependencies**

Root catalog: `"effect": "^4.1.7"`, `"@effect/vitest": "^4.1.7"`. `packages/room-server/package.json`: `dependencies.effect: "catalog:"`, `devDependencies["@effect/vitest"]: "catalog:"`. Run `bun install` (never hand-edit `bun.lock`).

Expected: install succeeds; `bun sherif` clean.

- [ ] **Step 2: Rewrite the timer tests in `ttl.test.ts`**

Keep the two constant tests and `"does nothing and returns a no-op handle when interval is 0"`. Delete the two `vi.useFakeTimers` tests and add (all `it.effect`, default `TestClock`; fork the loop with `Effect.forkScoped(sweepLoop(...))`):

```ts
it.effect("does not sweep before the first interval elapses", () =>
  Effect.gen(function* () {
    // sweep = vi.fn(() => Promise.resolve())
    yield* Effect.forkScoped(sweepLoop(() => [{ sweepStaleMembers: sweep }], 100, onError));
    yield* TestClock.adjust(99);
    expect(sweep).toHaveBeenCalledTimes(0);
  }));

it.effect("sweeps every resident actor once per interval", ...);
// two actors, adjust(250) → each sweep called 2 times

it.effect("reports a rejected sweep and keeps sweeping the others and later ticks", ...);
// bad rejects new Error("boom"); adjust(100) → good ×1, onError called once with that Error
// adjust(100) → good ×2

it.effect("does not start a new tick while a sweep is still running", ...);
// sweep returns a never-resolving promise; adjust(300) → sweep called 1 time

it.effect("stops sweeping once the loop fiber is interrupted", ...);
// fiber = forkScoped(...); adjust(100) → 1; Fiber.interrupt(fiber); adjust(500) → still 1
```

If a count lags because a sweep resolves on a real microtask after `TestClock.adjust`, add `yield* Effect.yieldNow` before the assertion — do not add real sleeps.

- [ ] **Step 3: Run to verify they fail**

Run: `bun --filter @projects/room-server test -- ttl`
Expected: FAIL — `sweepLoop` is not exported.

- [ ] **Step 4: Implement `sweepLoop` and re-base `startTtlSweeper` on it in `ttl.ts`**

- One tick = `Effect.forEach(iter(), sweepOne, { concurrency: "unbounded", discard: true })`, where `sweepOne` is `Effect.tryPromise({ try: () => actor.sweepStaleMembers(), catch: (cause) => new SweepFailed({ cause }) })` followed by `Effect.catchTag("SweepFailed", (e) => Effect.sync(() => onError(e.cause)))`.
- Repeat with `Schedule.spaced(intervalMs)` such that the first tick waits one interval (the "does not sweep before…" test decides: use `Effect.schedule` if its first run is delayed, otherwise `Effect.sleep(intervalMs).pipe(Effect.andThen(tick), Effect.forever)`).
- `startTtlSweeper`: `intervalMs <= 0` → no-op handle (unchanged). Otherwise `const fiber = Effect.runFork(sweepLoop(...))`; `stop: () => { Effect.runFork(Fiber.interrupt(fiber)); }`.
- Update the file's header comment: ticks are spaced _after_ the previous sweep completes (no overlap).

- [ ] **Step 5: Run tests and types**

Run: `bun --filter @projects/room-server test -- ttl && bun --filter @projects/room-server check-types && bun --filter server check-types`
Expected: PASS; `apps/server` compiles unchanged.

- [ ] **Step 6: Note the convention in `packages/room-server/CLAUDE.md`**

Add under Conventions: "Effect v4 is used internally (sweeper, auth cache, actor locks). Exports stay Promise-based — run effects at the module edge. The actor's injected `now` is bridged into Effect as a `Clock`; Effect-level unit tests use `@effect/vitest` + `TestClock`."

- [ ] **Step 7: Commit**

```bash
git add package.json bun.lock packages/room-server/package.json packages/room-server/src/ttl.ts packages/room-server/src/ttl.test.ts packages/room-server/CLAUDE.md
git commit -m "refactor(room-server): run TTL sweeper on an Effect schedule"
```

---

### Task 2: Auth revalidation on Effect `Cache`

**Files:**

- Create: `packages/room-server/src/actor-clock.ts`, `packages/room-server/src/actor-clock.test.ts`
- Rewrite: `packages/room-server/src/auth-revalidate.ts`
- Create: `packages/room-server/src/auth-revalidate.test.ts`
- Modify: `packages/room-server/src/room-actor.ts` (constructor, `detach`, `revalidateConnection`, `demoteToSpectator`; add private `run`)

**Interfaces:**

- Consumes: `AuthRevalidator`, `Connection` from `./types` (unchanged).
- Produces:
  - `export function clockFromNow(now: () => number): Clock.Clock` (`actor-clock.ts`) — millis from `now()`; nanos = `BigInt(now()) * 1_000_000n` for both current and monotonic; `sleep` delegates to a real `setTimeout` via `Effect.promise` (not used by actor code, but required by the interface).
  - In `auth-revalidate.ts`:
    - `AUTH_REVALIDATE_TTL_MS = 60_000` (kept), `AUTH_CACHE_CAPACITY = 4096`
    - `export class AuthLookupFailed extends Data.TaggedError("AuthLookupFailed")<{ readonly cause: unknown }> {}`
    - `export class ConnectionRevalidator extends Context.Service<ConnectionRevalidator, AuthRevalidator>()("room-server/ConnectionRevalidator") {}`
    - `export type SessionCache = Cache.Cache<string, { userId: string } | null, AuthLookupFailed, ConnectionRevalidator>` — key is `connectionId`.
    - `export const makeSessionCache: Effect.Effect<SessionCache>` — `Cache.makeWith(lookup, { capacity: AUTH_CACHE_CAPACITY, timeToLive: (exit) => Exit.isSuccess(exit) ? AUTH_REVALIDATE_TTL_MS : 0, requireServicesAt: "lookup" })`; lookup yields `ConnectionRevalidator` and wraps it in `Effect.tryPromise` → `AuthLookupFailed`.
    - `export type SessionCheck = "valid" | "lost"`
    - `export function checkSession(cache: SessionCache, connectionId: string, expectedUserId: string, revalidate: AuthRevalidator): Effect.Effect<SessionCheck>` — `Cache.get` with `ConnectionRevalidator` provided; `null` or different `userId` → `"lost"`; `AuthLookupFailed` → `Effect.logError("revalidateAuth failed; treating session as still valid", e.cause)` then `"valid"`.
    - `export function forgetConnection(cache: SessionCache, connectionId: string): Effect.Effect<void>` — `Cache.invalidate`.
  - The `AuthRevalidationCache` class is deleted (only `room-actor.ts` used it).

- [ ] **Step 1: Write the failing tests**

`actor-clock.test.ts`:

```ts
it.effect("Clock.currentTimeMillis reads the injected now", () =>
  Effect.gen(function* () {
    let t = 42;
    const read = Clock.currentTimeMillis.pipe(
      Effect.provideService(
        Clock.Clock,
        clockFromNow(() => t),
      ),
    );
    expect(yield* read).toBe(42);
    t = 1_000;
    expect(yield* read).toBe(1_000);
  }),
);
```

`auth-revalidate.test.ts` (all `it.effect`, `TestClock`; revalidator is a `vi.fn<AuthRevalidator>`):

- `"looks the session up once per 60s per connection"` — check ×2 → 1 call; `TestClock.adjust(59_999)` → check → 1 call; `adjust(1)` → check → 2 calls.
- `"reports lost when the session lookup returns null"` → `"lost"`.
- `"reports lost when the session now belongs to a different user"` (returns `{ userId: "mallory" }`, expected `"alice"`) → `"lost"`.
- `"treats a failed lookup as valid and does not cache it"` — first call rejects `new Error("db down")`, second resolves `{ userId: "alice" }`: check → `"valid"`; check again (no clock advance) → 2 calls.
- `"shares one lookup between concurrent checks of the same connection"` — `Effect.all([check, check], { concurrency: "unbounded" })` → 1 call.
- `"forgetConnection forces a fresh lookup"` — check, `forgetConnection`, check → 2 calls.

- [ ] **Step 2: Run to verify they fail**

Run: `bun --filter @projects/room-server test -- actor-clock auth-revalidate`
Expected: FAIL — `clockFromNow` / `checkSession` not exported.

- [ ] **Step 3: Implement `actor-clock.ts` and `auth-revalidate.ts`** per the Interfaces block.

- [ ] **Step 4: Run the new tests**

Run: `bun --filter @projects/room-server test -- actor-clock auth-revalidate`
Expected: PASS.

- [ ] **Step 5: Wire into `RoomActor`**

- Fields: replace `authCache` with `private readonly sessionCache: SessionCache` (`Effect.runSync(makeSessionCache)` in the constructor) and `private readonly clock: Clock.Clock = clockFromNow(this.now)` (assign after `now`).
- Add `private run<A>(effect: Effect.Effect<A>): Promise<A>` — `Effect.runPromise(effect.pipe(Effect.provideService(Clock.Clock, this.clock)))`.
- `revalidateConnection`: keep the three early-returns (no revalidator / spectator / `userId === null`); replace the `isFresh` + `try/catch` + `markValidated` block with `const check = await this.run(checkSession(this.sessionCache, conn.connectionId, conn.userId, conn.revalidateAuth))`; on `"lost"` → `await this.demoteToSpectator(conn)` and return false.
- `detach` and `demoteToSpectator`: `this.authCache.evict(id)` → `await this.run(forgetConnection(this.sessionCache, id))` (`detach` is already async; keep its ordering).

- [ ] **Step 6: Run the actor suites — the Clock bridge proof**

Run: `bun --filter @projects/room-server test && bun --filter @projects/room-server check-types`
Expected: PASS with **no edits** to `room-actor.session-loss.test.ts` (its `"calls the per-conn revalidator at most once per ~60s"` test drives `now`, which now reaches `Cache` through `clockFromNow`).

- [ ] **Step 7: Commit**

```bash
git add packages/room-server/src/actor-clock.ts packages/room-server/src/actor-clock.test.ts packages/room-server/src/auth-revalidate.ts packages/room-server/src/auth-revalidate.test.ts packages/room-server/src/room-actor.ts
git commit -m "refactor(room-server): revalidate sessions through an Effect Cache"
```

---

### Task 3: Actor admission + rehydrate on `Semaphore`

**Files:**

- Modify: `packages/room-server/src/room-actor.ts` (`ensureAdmitted`, `ensureRehydrated`, fields)
- Test: `packages/room-server/src/room-actor.attach.test.ts`, `packages/room-server/src/room-actor.rehydrate.test.ts`

**Interfaces:**

- Consumes: `RoomActor.run` and `clock` from Task 2.
- Produces: nothing new exported. Private fields `admissionLock` / `rehydrateLock: Semaphore.Semaphore` (`Semaphore.makeUnsafe(1)`) replace `admissionChain` and `rehydratePromise`; `rehydrated: boolean` stays.

- [ ] **Step 1: Write the failing-path regression tests** (they should pass on today's code too; they pin behaviour the refactor must keep)

`room-actor.attach.test.ts`:

```ts
it("a failed admission does not block the next one", async () => {
  // alice attaches (slot 0). Insert a room_member row for bob directly via
  // insertMemberRow(testDb, room.id, "bob", 5, 0) so the actor's in-memory
  // map doesn't know it → attach(bob) picks slot 1 and its insert hits the
  // (room_id, user_id) PK.
  await expect(actor.attach(bob)).rejects.toThrow();
  await actor.attach(carol);
  expect(lastSnapshot(carol).yourRole).toBe("member"); // carol got slot 1
});
```

`room-actor.rehydrate.test.ts`:

```ts
it("retries rehydration on the next attach after a failure", async () => {
  // Insert a room_event row whose payload is "{" (JSON.parse throws).
  await expect(actor.attach(alice)).rejects.toThrow();
  // Delete that row, then:
  await actor.attach(alice);
  expect(lastSnapshot(alice).yourRole).toBe("member");
});
```

Use the existing snapshot reader helpers in `_room-actor-test-utils.ts` (whatever name they export) and `seedUser` for bob/carol.

- [ ] **Step 2: Run them against current code**

Run: `bun --filter @projects/room-server test -- room-actor.attach room-actor.rehydrate`
Expected: PASS (regression pins). If either fails on current code, stop and report — that's a pre-existing bug, not part of this refactor.

- [ ] **Step 3: Replace the admission chain**

`ensureAdmitted(userId)` returns `this.run(<effect>)` where the effect is `Effect.suspend` → (`this.members.get(userId)` hit → `Effect.succeed(existing)`; miss → `Effect.tryPromise({ try: () => this.admitNewMember(userId), catch: (cause) => cause })`), wrapped with the `admissionLock` permit (`Semaphore.withPermit` — check the dual's argument order at `effect/dist/Semaphore.d.ts:412`). Delete `admissionChain` and keep the existing explanatory comment, reworded for the lock. The rejection reaching `attach`'s caller must be the original DB error.

- [ ] **Step 4: Replace the rehydrate single-flight**

`ensureRehydrated()`: `this.run(Semaphore.withPermit(rehydrateLock, Effect.suspend(() => this.rehydrated ? Effect.void : Effect.tryPromise({ try: () => this.runRehydrate(), catch: (cause) => cause }))))` (same arg-order caveat). Delete `rehydratePromise`. Add a one-line comment: a lock rather than `Effect.cached`, because a failed rehydrate must be retried.

- [ ] **Step 5: Run the full package suite**

Run: `bun --filter @projects/room-server test && bun --filter @projects/room-server check-types && wc -l packages/room-server/src/room-actor.ts`
Expected: PASS, including the existing `"admits only once across two concurrent first-attaches…"` and `"…different users into different slots"`; line count ≤ 781.

- [ ] **Step 6: Commit**

```bash
git add packages/room-server/src/room-actor.ts packages/room-server/src/room-actor.attach.test.ts packages/room-server/src/room-actor.rehydrate.test.ts
git commit -m "refactor(room-server): serialise admission and rehydrate with Effect semaphores"
```

---

## Branch finish

- [ ] Run `bun check` from the repo root. Expected: all green (types, oxlint + anti-slop, oxfmt, knip, sherif, tests incl. `apps/server` `test:bun` WS integration, build, doctor, db:check).
- [ ] `bun --filter @projects/room-server build` and confirm `dist/` still emits every entry in `package.json#exports`.
- [ ] Per the bundle-refactor-commits preference, offer to squash the three commits into one `refactor: room-server effect adoption (sweeper, auth cache, actor locks)` before opening a PR.
