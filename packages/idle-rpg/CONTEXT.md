# Idle RPG

> **In progress.** Built slice by slice from PRD #59, then Woodcutting from PRD #78; terms for later slices (Tools, Tiers, Offline Cap, Away Summary, Save Conflict) may not be in code yet.

A single-player idle game where the player picks an **Action** in a **Skill** and it repeats on its own, earning **XP** and **Items** — including while the tab is closed. Local-first: runs entirely in the browser today, with the data model shaped so saves can later sync to the server.

## Language

### Progression

**Skill**:
A trainable discipline (Mining, Smithing, Fishing, Cooking, Woodcutting) with its own XP total and level. Gathering Skills (Mining, Fishing, Woodcutting) take no input Items.
_Avoid_: Job, profession, class

**XP**:
Experience points earned in one **Skill**; the **Level** is derived from it, never stored.
_Avoid_: Exp, points

**Level**:
A **Skill**'s rank (1–100), computed from its **XP** via a fixed **XP Curve**.
_Avoid_: Rank, tier

**XP Curve**:
The fixed table mapping **XP** totals to **Levels**, identical for every **Skill**. Each Level costs a quadratic plus an exponential term, and past Level 40 a steep extra term, so most of the curve sits above Level 40: early Levels come in minutes, Level 40 within a day of play, and the last ones take hundreds of hours. One night of Offline Progress reaches roughly Level 30; one full **Offline Cap** from Level 1 stays short of Level 50. The **Save** keeps raw XP, so retuning the curve can move a Skill's Level but never takes earned XP away.
_Avoid_: Level table, progression curve

**Level Requirement**:
The minimum **Level** in an **Action**'s **Skill** needed to start it; in v1 Levels only unlock Actions, never improve them.
_Avoid_: Unlock level, gate

**Tier**:
A material band shared across Skills — bronze (1), iron (15), steel (30), mithril (45), adamant (60), orichalcum (75), starmetal (90) — that groups Actions, Items and Tools of similar Level Requirement. Each Tier's bar unlocks at its Level and its eight pieces of gear between + 1 and + 9 (axe, helmet, pickaxe, harpoon, sword, shield, legs, chestplate).
_Avoid_: Grade, rank, quality

### Activity

**Action**:
A repeatable recipe within one **Skill** — fixed interval, optional input **Items**, output **Items**, and XP per completion (e.g. "Mine copper ore", "Smelt bronze bar").
_Avoid_: Task, job, activity, recipe

**Active Action**:
The single **Action** currently running, with the timestamp it started; at most one exists.
_Avoid_: Current task, queue

**Completion**:
One finished cycle of the **Active Action**, which consumes its inputs and grants its outputs and XP.
_Avoid_: Tick, cycle, craft

**Offline Progress**:
The **Completions** computed on load from the time elapsed since the **Active Action** started, capped at the **Offline Cap** and stopping early if inputs run out.
_Avoid_: Idle gains, catch-up

**Offline Cap**:
The most elapsed time **Offline Progress** will credit (7 days).
_Avoid_: Max idle time

**Stop Reason**:
Why the last **Active Action** ended — the player stopped it, or an input **Item** ran out (naming the Item).
_Avoid_: Error, failure

**Away Summary**:
What **Offline Progress** granted since the player was last here (tab closed or hidden for at least 60 seconds): Items gained/spent, XP gained, and the **Stop Reason** if the Action ended. Shorter absences are credited silently.
_Avoid_: Welcome back screen, offline report

### Inventory

**Item**:
A stackable resource (e.g. copper ore, bronze bar, raw shrimp, cooked shrimp, oak log) held as a count.
_Avoid_: Resource, material, loot

**Tool**:
An **Item** made by Smithing that shortens the interval of every **Action** in one gathering **Skill** (pickaxe → Mining, harpoon → Fishing).
_Avoid_: Gear, equipment, upgrade

**Best Tool**:
The highest-tier **Tool** the player owns for a **Skill**; it is applied automatically — there is no equipping.
_Avoid_: Equipped tool, active tool

## Relationships

- A **Skill** has many **Actions**; an **Action** belongs to exactly one **Skill**
- An **Action** may consume **Items** produced by an **Action** in another **Skill** (Mining → Smithing, Fishing → Cooking)
- An **Action** has exactly one **Level Requirement** in its own **Skill**
- A **Completion** is deterministic: the same **Action** always consumes and grants the same Items and XP (no failure chance in v1)
- Smithing produces **Tools**; Mining and Fishing each use at most one **Best Tool**; Cooking and Smithing use none in v1. A Tool of Tier _n_ shortens intervals by _n_ × 10%
- **Tools** are the only thing that changes an **Action**'s interval — **Levels** never do
- There is at most one **Active Action** at a time
- **Offline Progress** is a batch of **Completions** of the **Active Action**, computed by exactly the same rule that credits Completions while the player watches; online and offline differ only in batch size
- When an **Active Action** can't pay its inputs it ends — there is then no **Active Action** — and its **Stop Reason** is recorded
- An **Away Summary** reports one batch of **Offline Progress**

## Example dialogue

> **Dev:** "If I close the tab while smelting bronze bars and come back an hour later, do I get an hour of **Completions**?"
> **Domain expert:** "Only as many as your ores cover — **Offline Progress** stops at the first **Completion** whose inputs you can't pay for. The Action ends, and your **Away Summary** says 'stopped: out of tin ore'. Nothing restarts on its own."
> **Dev:** "And if I'm gone a week?"
> **Domain expert:** "You're credited the **Offline Cap** — 7 days — and no more."

### Persistence

**Save**:
The player's entire game state on one device — Skills' XP, Items, the Active Action, and its revision — and the unit that will sync.
_Avoid_: Profile, account, slot

**Save Conflict**:
A sync where the cloud **Save** has moved on since this device last synced; the player resolves it by keeping one Save whole.
_Avoid_: Merge, sync error

## Future direction

Combat (v2+) is the intended sink for cooked food and smithed arms and armour (swords, shields, helmets, legs, chestplates); a later crafting Skill for silver and gold bars; a later Skill (Firemaking, Fletching or similar) for logs. Until then, these are deliberate dead ends. Axes become Woodcutting Tools in a later slice of PRD #78; until then they are dead ends too.

## Flagged ambiguities

- "Idle clicker" — resolved: this is an idle game (actions repeat on a timer), **not** a clicker (no per-click rewards).
