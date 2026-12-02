# Prototype: workout-timer persistence on a TanStack DB localStorage collection

**PROTOTYPE — throwaway. Delete this whole directory once the question is answered.**

## The question

The timer persists `sets` and `workouts` to `localStorage` via a hand-rolled
`src/storage.ts` (JSON serialize, manual `subscribe`/`notify`, a `storage`-event
listener for cross-tab sync, a v1→v2 migration) plus CRUD in `src/use-timers.ts`.

**Does modeling that as TanStack DB localStorage collections feel right — and do
the live-query + persistence ergonomics earn the new dependency** for a
local-only, single-user timer?

## Run it

```
bun --filter @projects/workout-timer proto:db
```

Drive it by hand: `[s]` add set, `[w]` add workout, `[a]` attach latest set to
latest workout, `[d]` delete latest set (watch the workout's slot flip to
`⟨deleted set⟩`), `[r]` rename, `[x]` clear, `[q]` quit. State persists to
`.store.json` next to this file — quit and rerun, it's still there.

## What this prototype touches / fakes

- **Real:** the actual `arktype` schemas from `../src/schemas.ts` (plugged in as
  Standard Schemas), the real `sets`/`workouts` shape, real persistence across runs.
- **Faked:** a file-backed `StorageApi` shim stands in for `window.localStorage`
  (Node has no `window`). Cross-tab `storageEventApi` is a no-op (one process).
- **Not built:** the timer engine, React UI, migration. Out of scope for the question.

## Things to feel for while driving it

1. `collections.ts` vs `src/storage.ts` + the subscribe plumbing in `use-timers.ts`
   — is the deleted boilerplate worth the dependency?
2. The `setsByName` live query: flat entities sort/filter reactively for free.
3. `[a]` then `[d]`: workouts resolve slot→set-name **in plain JS** (`resolveWorkouts`),
   NOT a relational join — because `slots` is an embedded array on the workout doc.

## VERDICT — _fill in after driving it_

- Did the collection API feel like a real simplification, or lateral churn?
- The nested-`slots` finding: keep embedded + resolve in JS, or normalize `slots`
  into their own collection to get reactive joins? Does that change the answer?
- Migration (v1→v2) has no home in the localStorage collection — blocker or fine?
- Decision: _(adopt for timer / adopt only as a stepping-stone to sync / drop)_

## Cleanup when done

- `rm -rf packages/workout-timer/prototype-tanstack-db`
- `bun remove @tanstack/db --cwd packages/workout-timer` (added as a throwaway dev dep)
- revert the `**/prototype-*/**` entry in `oxlint.config.ts`
- drop the `proto:db` script from `packages/workout-timer/package.json`
