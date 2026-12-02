---
name: work-issue
description: Take one `ready-for-agent` GitHub issue from claim to open PR — pick or accept an issue, claim it with the `agent-in-progress` label, build it test-first in a worktree off `origin/main`, pass `bun check` and the merge-ready gate, then open a PR that closes the issue. Use when the user says "work issue #N", "pick up the next issue", "grab a ready-for-agent issue", "run the factory", or invokes `/work-issue`.
---

# Work an issue

The build step of the factory loop: `to-prd` → `to-issues` → `triage` → **`work-issue`** → review → merge. One invocation = one issue = one PR. Issue conventions: [docs/agents/issue-tracker.md](../../../docs/agents/issue-tracker.md); labels: [docs/agents/triage-labels.md](../../../docs/agents/triage-labels.md).

## Quick start

```sh
bun scripts/next-issue.ts          # startable issues, lowest number first
bun scripts/next-issue.ts --all    # include blocked / claimed, with blockers
```

## Workflow

1. **Pick.** If given `#N`, use it — but refuse if it lacks `ready-for-agent`, has `agent-in-progress`, is a `prd`, or its `## Blocked by` issues are still open (`--all` shows them). Otherwise take the first entry from `next-issue.ts`. Empty list → report what is blocked on what and stop.

2. **Claim** before writing any code, so parallel agents skip it:

   ```sh
   gh issue edit N --add-label agent-in-progress
   gh issue comment N --body "Claimed by an agent — branch \`issue/N-<slug>\`."
   ```

3. **Isolate.** Fresh worktree off the latest main — never work on `main` or in the user's checkout:

   ```sh
   git fetch origin main
   git worktree add .claude/worktrees/issue-N -b issue/N-<slug> origin/main
   cd .claude/worktrees/issue-N && bun install && bun check-types
   ```

   Type-checking first matters: type-aware lint reads workspace types from each package's `dist/*.d.ts`, which only `tsc --build` emits. A fresh worktree fails lint with hundreds of `error`-type findings until `check-types` has run.

4. **Load context**, in this order: `gh issue view N --comments`; the parent PRD (`Parent:` / `PRD: #M`); `CONTEXT-MAP.md` → the relevant `CONTEXT.md`; `CLAUDE.md` of every workspace touched; ADRs in `docs/adr/` for the area. Use glossary terms in code, tests, commits and the PR.

5. **Stop if underspecified.** If acceptance criteria are ambiguous or contradict an ADR or `CONTEXT.md`, don't guess:

   ```sh
   gh issue comment N --body "<specific questions>"
   gh issue edit N --remove-label agent-in-progress --remove-label ready-for-agent --add-label needs-info
   ```

   Remove the worktree and stop.

6. **Build** with the `tdd` skill (and `house-style`): one acceptance criterion → one failing test → pass → refactor. UI-visible behaviour also gets a Playwright spec in `apps/e2e`. Stay inside the issue's scope; note follow-ups for the PR body instead of doing them.

7. **Verify.** `bun check` green, then `bun e2e` if UI or realtime behaviour changed, then the `pr-ready` gate. Fix and repeat until all pass.

8. **Ship.** Conventional commits (`feat:`, `fix:`, `test:`…). Push and open the PR using `.github/pull_request_template.md`:

   ```sh
   git push -u origin issue/N-<slug>
   gh pr create --title "feat: <slice in domain terms>" --body-file <filled template with "Closes #N">
   ```

   Leave `agent-in-progress` on; merging closes the issue. Comment the PR link on the issue.

9. **Report** the PR URL, each acceptance criterion → the test covering it, and any follow-ups noted.

## Don'ts

- Don't merge the PR, approve it, or push to `main`.
- Don't edit the parent PRD or other issues' labels.
- Don't widen scope — out-of-scope findings go in the PR body as follow-ups.
- Don't skip the claim; two agents on one issue waste a run and conflict.
- Don't delete the worktree while the PR is open; remove it (`git worktree remove`) after merge.
