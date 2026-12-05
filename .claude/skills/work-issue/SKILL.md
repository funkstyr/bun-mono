---
name: work-issue
description: Take one `ready-for-agent` GitHub issue from claim to open PR — pick or accept an issue, claim it with the `agent-in-progress` label, build it test-first in a worktree off `origin/main` (or stacked on an open blocker's PR), pass `bun check` and the merge-ready gate, then open a PR that closes the issue. Use when the user says "work issue #N", "pick up the next issue", "grab a ready-for-agent issue", "run the factory", or invokes `/work-issue`.
---

# Work an issue

The build step of the factory loop: `to-prd` → `to-issues` → `triage` → **`work-issue`** → review → merge. One invocation = one issue = one PR. Issue conventions: [docs/agents/issue-tracker.md](../../../docs/agents/issue-tracker.md); labels: [docs/agents/triage-labels.md](../../../docs/agents/triage-labels.md).

## Quick start

```sh
bun scripts/next-issue.ts          # startable issues, lowest number first, each with a `stack` plan
bun scripts/next-issue.ts --all    # include waiting / claimed, with the reason
bun scripts/next-issue.ts --stack-on <PR>   # override: plan every issue on top of <PR> (user-requested only)
```

## Workflow

1. **Pick.** If given `#N`, use it — but refuse if it lacks `ready-for-agent`, has `agent-in-progress`, is a `prd`, or its `stack.kind` is `wait` (`--all` shows the reason). Otherwise take the first entry from `next-issue.ts`. Empty list → report what is waiting on what and stop.

   The entry's `stack` decides where the branch starts ([stacked PRs](#stacked-prs)):
   - `main` — every blocker is closed; branch off `origin/main`.
   - `stack` — an open blocker has an open PR; branch off `stack.branch` and join its stack. `stack.chain` is the stack's PR numbers, bottom to top.

2. **Claim** before writing any code, so parallel agents skip it:

   ```sh
   gh issue edit N --add-label agent-in-progress
   gh issue comment N --body "Claimed by an agent — branch \`issue/N-<slug>\`."
   bun issue:status N in-progress   # the Issues board's card → In progress
   ```

3. **Isolate.** Fresh worktree off the base from step 1 — `main`, or `stack.branch` — never work on `main` or in the user's checkout:

   ```sh
   BASE=main   # or the stack.branch from step 1, e.g. issue/61-mining-chain
   git fetch origin "$BASE"
   git worktree add .claude/worktrees/issue-N -b issue/N-<slug> "origin/$BASE"
   cd .claude/worktrees/issue-N && bun install && bun check-types
   ```

   The branch name must stay `issue/N-<slug>`: `next-issue.ts` maps PRs back to issues by it.

   Type-checking first matters: type-aware lint reads workspace types from each package's `dist/*.d.ts`, which only `tsc --build` emits. A fresh worktree fails lint with hundreds of `error`-type findings until `check-types` has run.

4. **Load context**, in this order: `gh issue view N --comments`; the parent PRD (`Parent:` / `PRD: #M`); `CONTEXT-MAP.md` → the relevant `CONTEXT.md`; `CLAUDE.md` of every workspace touched; ADRs in `docs/adr/` for the area. Use glossary terms in code, tests, commits and the PR.

5. **Stop if underspecified.** If acceptance criteria are ambiguous or contradict an ADR or `CONTEXT.md`, don't guess:

   ```sh
   gh issue comment N --body "<specific questions>"
   gh issue edit N --remove-label agent-in-progress --remove-label ready-for-agent --add-label needs-info
   ```

   Move the card back with `bun issue:status N backlog`, remove the worktree and stop.

6. **Build** with the `tdd` skill (and `house-style`): one acceptance criterion → one failing test → pass → refactor. UI-visible behaviour also gets a Playwright spec in `apps/e2e`. Stay inside the issue's scope; note follow-ups for the PR body instead of doing them.

7. **Verify.** `bun check` green, then `bun e2e` if UI or realtime behaviour changed, then the `pr-ready` gate against `$BASE`. Fix and repeat until all pass.

8. **Ship.** Conventional commits (`feat:`, `fix:`, `test:`…). Rebase onto the latest base right before pushing, so the PR never opens behind it (`main` merges only up-to-date branches, and `automerge` waits for that). If the rebase brought in new commits, re-run `bun check` (and `bun e2e` if UI or realtime behaviour changed) before pushing. Then push and open the PR using `.github/pull_request_template.md`. Keep the body's prose short and lead **What** with the smallest visual that makes the change clear (a call tree, file tree, or diff sketch of the shape that changed); **How to verify** shows the evidence: the test that was red and is now green, or before/after output.

   ```sh
   git fetch origin "$BASE" && git rebase "origin/$BASE"
   git push -u origin issue/N-<slug>   # --force-with-lease if the branch was pushed before
   gh pr create --base "$BASE" --title "feat: <slice in domain terms>" --body-file <filled template with "Closes #N">
   ```

   When stacking, link the new PR on top of the blocker's stack — `stack.chain` then the new PR, bottom to top:

   ```sh
   gh stack link <stack.chain...> <new-pr-number>
   ```

   **UI changes carry PR media.** Once the PR is open, add or update an `@pr-media` spec for the changed flow (`apps/e2e/tests/pr-media/`) and run `bun pr-media` on the branch: it posts phone screenshots (light and dark) and a GIF per flow as a comment. For a before/after, also run `bun pr-media --pr <N> --label before` from a checkout of `$BASE`. Note in the PR body if ffmpeg was missing (no GIFs).

   Add `Stacked on #<blocker PR>` to the PR body. Leave `agent-in-progress` on; merging closes the issue. Comment the PR link on the issue, and move its card: `bun issue:status N in-review` (the board moves it to Done when the merge closes the issue).

   If `issue:status` fails (for example a `gh` login without the `project` scope), say so in the report and carry on: the board is a view, not a gate.

9. **Report** the PR URL, each acceptance criterion → the test covering it, and any follow-ups noted.

## Stacked PRs

Dependent slices ship as [GitHub stacked PRs](https://docs.github.com/en/pull-requests/get-started/about-stacked-prs) (`gh extension install github/gh-stack`) instead of waiting for their blocker to merge. Each issue is still one branch and one PR; a stack is the chain of PRs along `## Blocked by`.

- **Stacks are linear.** An issue only stacks when its open blockers all sit on one chain and the top one has nothing above it. Two slices blocked by the same open PR can't both stack on it — the second waits until the first merges, then starts off `main`. `next-issue.ts` encodes this; trust its `wait` reason.
- **Override: stack on a chosen PR** — only when the user asks (e.g. "do the rest of the PRD in one stack", "work #63 on #73"). Run `next-issue.ts --stack-on <PR>` and use that plan instead of the default one. It still refuses a PR that isn't open or isn't the top of its stack, an open blocker missing from that stack, and an issue that already has a PR. Say in the PR body that it was stacked by request and which of the PRs below it it doesn't actually depend on.
- **Use `gh stack link`, not `gh stack init` / `add`.** Work happens in per-issue worktrees, and `link` builds the stack on GitHub from existing PRs without local tracking.
- **Blocker changed under you** (review fixes pushed to a lower PR): `gh stack checkout <your-pr>` then `gh stack rebase` and `gh stack push`. On a conflict, resolve, `git add`, `gh stack rebase --continue`.
- **Merging is the human's call.** They merge from the bottom up (`gh stack merge <pr> --squash`, or the web UI). GitHub rebases and retargets the remaining PRs onto `main`; each squash closes its own issue via `Closes #N`.

## Don'ts

- Don't merge the PR or the stack (`gh stack merge`), approve it, or push to `main`.
- Add `automerge` when the PR is low or medium risk under [docs/agents/automerge.md](../../../docs/agents/automerge.md) (UI changes count as medium when their PR media is posted and phone e2e passes): add it after opening the PR (`gh pr edit <n> --add-label automerge`) and give the tier and reason in the PR body. For a high-risk PR leave it off and say which rule made it so. Never add it to a stacked PR or one with an open decision, and never remove it once the maintainer has added it.
- Don't stack on a PR that isn't an open blocker unless the user asked for the `--stack-on` override; never on a branch that already has a PR above it.
- Don't edit the parent PRD or other issues' labels.
- Don't widen scope — out-of-scope findings go in the PR body as follow-ups.
- Don't skip the claim; two agents on one issue waste a run and conflict.
- Don't delete the worktree while the PR is open; remove it (`git worktree remove`) after merge.
