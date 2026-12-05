# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

For local-markdown issues, these strings are written as a `Status: <role>` line near the top of each issue file.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| -------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`    | Requires human implementation            |
| `wontfix`                  | `wontfix`            | Will not be actioned                     |

### Workflow labels (not triage roles)

| Label               | Meaning                                                                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `prd`               | Parent product-requirements issue; never implemented directly                                                                                |
| `agent-in-progress` | Claimed by an agent running `work-issue`; other agents skip it. Removed if the agent hands back                                              |
| `automerge`         | PRs only: squash-merges once required checks pass. The maintainer, or an agent for PRs meeting the low-risk bar (`docs/agents/automerge.md`) |

Dependencies between slices live in the issue body under a `## Blocked by` (or `### Blocked by`) heading. `bun scripts/next-issue.ts` lists unclaimed `ready-for-agent` issues whose blockers are all closed, or whose open blockers already have an open PR to stack on (see the `work-issue` skill's Stacked PRs section).

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

Edit the right-hand column to match whatever vocabulary you actually use.
