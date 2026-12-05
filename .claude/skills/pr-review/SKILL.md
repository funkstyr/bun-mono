---
name: pr-review
description: Review the current branch's diff (or the latest commit on main) against projects's house style, TypeScript conventions, test discipline, and security baselines. Use when the user is about to push, open a PR, or asks "review my branch", "review before push", or "code review this".
---

# PR review

Reviews not-yet-pushed work against the project's actual standards, not generic CR heuristics. Rules come from [[house-style]] and the checks below — anything mechanical (`oxlint`, `oxfmt`, `tsc`) is delegated to `bun check`; this skill catches what those tools can't.

## Workflow

1. **Pick the diff range** — auto-detect, don't ask:
   - On a branch other than `main` → `git diff main...HEAD` (use the three-dot range so renames + merges are handled).
   - On `main` → `git show HEAD` (the latest commit).
   - If the user passed a ref (e.g. `/pr-review HEAD~3`), use `git diff <ref>...HEAD`.
   - Also include uncommitted changes if any: `git diff` + `git diff --cached`. Flag them as "uncommitted" in the report — they won't be in the push.

2. **Run `bun check`** before reviewing. If it fails, stop and report the failure as a must-fix; reviewing code that doesn't compile / lint / test is wasted work. The Stop hook already runs format + types after each turn, but `bun check` also runs tests and builds, which the hook skips.

3. **Walk the diff** applying [Review dimensions](#review-dimensions). For each finding capture: `file:line`, the rule (quote the source), severity (**must-fix / should-fix / nit**).

4. **Produce one categorized report** in the format below.

5. **Offer fixes** — ask: _"Apply the must-fix items? (y / pick / n)"_. On `y`, apply them sequentially, showing each diff and pausing for confirmation. Don't auto-fix should-fix or nits; those are judgment calls the user owns.

## Review dimensions

### House-style (see [SKILL.md](../house-style/SKILL.md))

- **No barrel `index.ts`**: every import targets the concrete duck file.
- **File size**: > 400 lines is a split candidate unless it's a single cohesive algorithm (e.g. `engine.ts`).
- **One concern per file**: a `.tsx` shouldn't also export hooks or generic utils — those move to their own duck.
- **Duck/feature layout**: new files land under a feature directory; no type-bucketed `components/` or `hooks/` directories.
- **Blank-line groups in function bodies**: each phase (extract → compute → guard → emit) separated by a blank; a `const` and its immediate guard packed; parallel facts of the same shape packed; **every** `useState` / `useMemo` / `useCallback` starts its own phase with a blank above it.
- **JSX siblings**: distinct siblings get blanks; `.map()` output and list-shaped same-tag siblings (consecutive `<DropdownMenuItem>`) stay packed; label+value composing one visual line stays packed.

### TypeScript

- No `enum`, no `namespace` (banned by `erasableSyntaxOnly`). Use string-literal unions.
- No `any`; reach for `unknown` and narrow, or fix the type at the boundary.
- `type` over `interface` unless declaration merging is required.
- `readonly Array<T>` / `ReadonlySet<T>` on values returned from pure functions.
- Branded primitives where invariants exist (`type Seat = 0 | 1 | 2 | 3`, not `number`).
- New library packages with hand-written public surface → confirm `isolatedDeclarations: true`. Packages wrapping a schema/DSL builder (drizzle, better-auth, oRPC, t3-env, cva, arktype) are exempt — see the [caveat table](../house-style/SKILL.md#schema-builders-and-isolateddeclarations).
- New duck file → `package.json#exports` entry was added (via `bun turbo gen export`).

### Tests

- No tests that restate the type signature or the implementation. If TypeScript already rejects it, don't write a test for it.
- Pure-function tests preferred over DOM render assertions. `vitest-playwright` only when the test genuinely needs a real browser.
- No mocks of internal collaborators within the same package — if you need to, the seam is wrong.
- Test names describe one behavior, not "works correctly".
- New behavior in a duck → matching test in `<duck>.test.ts`.

### Spec

Review against what was asked, separately from how the code is written: a change can follow every rule above and still build the wrong thing. Find the originating issue (`Closes #N` in the PR body or commits, else the `issue/N-…` branch name) and read it with `gh issue view N`; no issue → say "no spec" in the report and skip this section.

- An acceptance criterion missing or only partly done → **must-fix**. Quote the criterion.
- A criterion that looks done but behaves wrong → **must-fix**.
- Behaviour the issue didn't ask for (scope creep) → **should-fix**: move it to a follow-up unless the PR body says why it belongs.

### Code smells (nits only)

A baseline of Fowler smells (_Refactoring_, ch. 3), adapted from upstream `mattpocock/skills` `code-review`. Each is a judgement call: report it as a **nit**, never must-fix or should-fix, worded as a heuristic ("possible Feature Envy") with the hunk quoted. A documented rule wins: where house-style or a `CLAUDE.md` endorses the pattern, don't flag it.

- **Mysterious Name**: a function, variable or type whose name doesn't say what it does or holds. → rename it, using the `CONTEXT.md` glossary term; if no honest name comes, the design is murky. (Lint only bans `shape` in names: `anti-slop/no-shape-in-symbol-names`.)
- **Duplicated Code**: the same logic appears in more than one hunk or file of the change. → extract it once and call it from both.
- **Feature Envy**: a function that reads another module's data more than its own. → move it next to the data it envies.
- **Data Clumps**: the same few fields or params keep travelling together. → bundle them into one named type and pass that.
- **Repeated Switches**: the same `switch` / `if`-cascade on the same union recurs across the change. → one lookup map, or one function both sites call. (`typescript/switch-exhaustiveness-check` covers each switch's cases, not the repetition.)
- **Shotgun Surgery**: one logical change forces scattered edits across many files. → gather what changes together into one duck.
- **Speculative Generality**: abstraction, options or hooks for needs the issue doesn't have. → inline it until a real need shows. (Unused exports and params are `knip` / `noUnusedParameters` territory; this is the used-but-needless kind.)
- **Message Chains**: long `a.b.c.d` / `a.b().c()` walks the caller shouldn't depend on. → hide the walk behind one function on the first object.
- **Middle Man**: a function, hook or component that only delegates onward. → call the real target directly. (Barrels are already banned by house-style.)
- **Refused Bequest**: a class that ignores or overrides most of what it extends. → drop the `extends`, compose instead.

Not in this list because house-style already covers them as review items above: **Primitive Obsession** (branded primitives) and **Divergent Change** (one concern per file).

### Security & correctness

- No secrets / API keys / tokens / `.env` contents in the diff. Grep the patch for high-entropy strings.
- HTTP / handler input validated via arktype at the boundary; don't re-validate downstream.
- DB access via Drizzle's parameterized API — no string-concatenated SQL.
- `dangerouslySetInnerHTML` only with explicitly sanitized input; flag every instance.
- `process.env` / `Bun.env` access goes through `@projects/env`, not raw.
- No new `console.log` of request bodies, tokens, or PII.
- Auth checks present on protected routes / oRPC procedures.

## Output format

```md
# PR review: <branch> → main (N files, +X / −Y)

`bun check`: ✅ pass | ❌ fail — <one-line summary, link to failing command>

## Must-fix

- **`packages/royalty/src/seat/seat-utils.ts:42`** — file is 480 lines mixing 3 hooks + 2 pure utils. House-style: "one concern per file ... should not also export hooks or generic utils."
- **`apps/server/src/auth.ts:18`** — `console.log(token)` leaks the session token on every request.

## Should-fix

- **`packages/api/src/router.ts:55`** — `payload: any`. Switch to `unknown` + arktype validator at the boundary.

## Nits

- **`packages/royalty/src/card/card-button.tsx:12-14`** — three `useCallback`s packed without blanks. House-style: "each hook is its own statement and starts its own phase."

## Notes

- <test gaps, follow-ups, anything not a finding but worth flagging>
```

After the report: **"Apply the must-fix items? (y / pick / n)"** — `pick` lets the user select a subset by number.

## What this skill does **not** do

- Doesn't run `/review` (the built-in cloud reviewer) — that's `/ultrareview` if the user wants multi-agent cloud review.
- Doesn't push, open PRs, or comment on GitHub — review only.
- Doesn't re-check things `oxlint` / `oxfmt` / `tsc` already enforced; trust `bun check`.
