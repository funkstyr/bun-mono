---
name: grill-me
description: Interview the user relentlessly about a plan or design until reaching shared understanding, resolving each branch of the decision tree. Use when user wants to stress-test a plan, get grilled on their design, or mentions "grill me".
---

Interview me relentlessly about every aspect of this plan until we reach a shared understanding. Map it as a **design tree**: every decision branches into the decisions that hang off it.

Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are already settled: the questions you can ask _now_ without guessing at answers you haven't heard yet. Ask the whole frontier in one round: number each question and give your recommended answer. Then wait for my answers before the next round.

Format a round like so:

```
**Q1 - <question title>**: <question body, may be several paragraphs or a list of options>

Recommended: <your answer>

---

**Q2 - <question title>**: <question body>

Recommended: <your answer>
```

Word each question so "yes" accepts your recommended answer.

My answers reshape the tree: settled decisions push the frontier outward and unblock the questions that depended on them. Recompute the frontier and ask the next round. A question whose answer depends on another question still open in this round belongs to a later round.

Finding _facts_ is your job, never mine. If a question can be answered by exploring the codebase (or `gh`, the docs, the ADRs), explore instead of asking; for a wide search, send a subagent with a fresh context rather than a fork of this conversation. The _decisions_ are mine: put each one to me and wait.

The session is done when the frontier is empty: every branch visited, nothing silently assumed. Don't act on the plan until I confirm we've reached a shared understanding.
