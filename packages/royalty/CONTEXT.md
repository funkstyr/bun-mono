# Royalty

A four-player shedding card game played with a standard 52-card deck. The first player to empty their hand wins. Shares some mechanics with Big Two / Choh Dai Di but is a distinct house ruleset — do **not** assume Big Two defaults; resolve rules explicitly.

## Scope (v1)

Two play modes, sharing one engine and one bot dispatcher, each on its own route:

- **Play mode** (route: `/royalty`): one human + three bots in a single browser tab. The human is dealt a **random seat** at session start (no seat-picker UI).
- **Watch mode** (route: `/royalty/watch`, **dev builds only**): no human, four bots play each other end-to-end. Useful for previewing strategy and testing the engine. Production builds have no such route (Not Found), and the Watch and sim code is left out of their bundles. A **sim panel** behind `?sim=1` (dev-only surface) repurposes Watch as a bot-tuning testbed — batch-runs many headless games with a per-seat strategy matrix and reports the role distribution per seat.

These two modes are frontend-only — no backend, no auth, no DB writes. Same architectural shape as `packages/tic-tac-toe`: a pure-functions engine package, a React hook owning state and pacing, a top-level app component, and thin public routes.

**Multiplayer** (routes: `/royalty/m`, `/royalty/m/:slug`) is a `royalty` Room kind, not part of this package's runtime: the reducer in `packages/room-server` wraps this engine and bots, and runs on the Bun server for signed-in Members (ADR-0007) or on the Cloudflare `apps/rooms-worker` for guests (ADR-0010). Seats, the queue and **Rotation** below apply there; Room terms are in `apps/server/CONTEXT.md`. The **Tribute** runs there too, between Games from the second on, driven by the server: the asker (King, then Queen) asks and returns as in solo, and every ask, hit and miss is public to Players and Spectators alike; only hands (and which cards were returned) stay private.

**Two strategy tiers.** Each seat has its own assigned **strategy module** (`easy` or `hard`), selected by the bot dispatcher at decision time. The engine itself is strategy-agnostic.

- **Easy**: the default, predictable opponent — plays the lowest legal hand, asks for high-ranked unknowns in tribute, returns its lowest cards. New-player friendly; surrenders low cards in tribute.
- **Hard**: a competent opponent that does _not_ simply dump low. Heuristic details are flagged for their own grilling session.

In **Play mode**, the start-screen toggle picks one tier for the session; all three opponents use it; the choice locks until the next session and resets to `easy` on each new session. In **Watch mode**, all four seats default to `hard`. In the **sim panel** (`?sim=1`), every seat is independently assignable so strategies can be compared head-to-head.

**Tribute UX.** A **banner** on the Table tells everyone, in words, who asks whom and how far it has got ("West (King) asks East (Joker) for a card — 0 of 2 received", then "West (King) returns 2 cards to East (Joker)"), with the latest ask's outcome ("Hit: East hands over 2♥", "Miss: East has no A♠"); the two Seats are highlighted in the strip. A seated Player's hand stays in the dock throughout, as the cards they'll hold in the next Game. The **ask phase**: at 640px of game area and wider, the asker uses a **card-grid picker** — a 4×13 grid of all 52 cards, with cards already known to the asker (in their own hand, received, or revealed as missed asks) crossed out; everyone else sees the same grid fill in. Below 640px the asker's dock becomes a **rank-then-suit picker** (13 rank buttons in two rows, then 4 suit buttons, all 44px) with the same known cards crossed out and the asks left and cards received counted; everyone else follows the banner. The **return phase** is picked straight from the asker's fan with a **Return N** action, as a play is. A hit moves the card from the target's Seat to the asker's; a miss shakes the named card (both off under reduced motion). When a bot asks the human, the banner and these animations show exactly what was asked, hit and missed.

**Persistence.** A single localStorage blob with two halves:

- `currentSession` — full in-progress session state (each player's hand, current trick, per-seat scores within the session, whose turn, pending bot-turn flag, per-seat strategy assignment — `null` for the human seat, a strategy module name for bot seats). Re-armed on mount; reloads resume the game where it left off.
- `lifetime` — across-all-sessions counts: total games played, finish counts for King / Queen / 3rd / Joker, longest King streak, longest Joker streak. Difficulty choice is **not** persisted across sessions — the start-screen toggle resets to `easy` each new session.

No migrations in v1. If the blob shape changes between deploys, the blob is dropped and stats reset.

**Information visibility.** During play:

- Each player sees only their own hand. Opponent hand contents are never revealed (except via tribute asks).
- Opponent hand sizes (card counts) are always visible.
- The current trick's plays — top hand, recent passes — are visible, with author labels.
- A **play log** records every hand played in the current game (player, hand type, cards). Collapsed by default; expandable for review. Cleared at the start of each new game. On a phone (below 640px of game area) it lives in the **Log/Chat sheet**: a sheet over the Table, opened from the **ticker** (one line at the top of the dock showing the newest play, pass or chat line and the unread chat count). The sheet shows the newest 20 entries until "Show all", has a Chat tab where the Room has chat, and leaves the dock usable while open.
- Pass turns are explicit: when any player passes, a transient "Pass" indicator appears at their seat.

**Pacing.** Bot timing is owned by the hook (not the engine) and exposed as named constants in the engine package for tuning in one place:

- Bot pass: ~250 ms
- Bot play: ~500 ms
- Bot tribute ask, per attempt: ~700 ms
- Bot tribute return, per card: ~400 ms
- Between games (result → tribute start): ~1200 ms in Watch and in a Room (a Room's results count it down); a solo Player's results wait for **Next game**

**Celebration.**

- **End of a game**: a **results sheet** (a bottom sheet, `@projects/core-ui/sheet`) reveals the places in order — King, Queen, 3rd, Joker — with Seat colours, the viewer's own row highlighted, and a line on what the finish means for the next **Tribute** ("Next game: you ask East (Joker) for 2 cards", "Next game: North (Queen) asks you for a card"). The celebration fits the viewer's own finish: **King** gets confetti (`@projects/core-ui/confetti`), **Queen** a smaller sparkle, **3rd** and **Joker** a calm, friendly line (the Joker's "better luck next round"), never fanfare. Motion comes from core-ui's tokens, so under reduced motion there is no confetti or sparkle and the places simply appear.
- **Solo**: the results wait for the Player: **Next game** is the sheet's main action and opens the next Game's Tribute (Watch moves on by itself after the between-games pause). Closing the sheet leaves Next game and a way back to the results on the Table; Restart and End session stay in the game's header actions.
- **End of a session**: triggered manually via an **End session** button. Opens the **session summary** in the same sheet style (games played, role counts for the session), then clears `currentSession` and rolls counts into `lifetime` stats.
- **Watch mode**: no celebrations at all — it's a viewer.
- **Multiplayer Rooms**: the same results sheet for everyone at the Table, open while the Game stands decided, with a bar counting down to the next deal (the Room's between-games pause; none when a table of bots won't deal again). The deal closes it; anyone can close it sooner and bring it back. Each Player in a Seat gets the celebration for their own finish (confetti only for their own King). **Spectators** see every Seat's place and both of the next Tribute's asks, never a highlighted row or a celebration. There is no **End session** button: the session ends when the Room's host closes the Room, and every viewer then sees the same session summary sheet, counting the Games they finished in a Seat in this Room and their titles. It isn't rolled into `lifetime` (solo only). From the summary the host can **Play again**: a new Room, which everyone else can follow with "Join the next game" (see **Play again** in `apps/server/CONTEXT.md`).

## Language

**Royalty**:
The card game this project implements. Always use this name in code, docs, and UI.
_Avoid_: Big Two, Choh Dai Di, Pusoy, Deuces, "the card game"

**Hand**:
A single legal play — one or more cards played together as a unit. Categorised by **hand type**.
_Avoid_: "play", "move", "meld"

**Hand type**:
The shape of a hand: single, pair, triple, quad (= **bomb**), straight, or **doubles-straight** (consecutive pairs, min 3 pairs). The hand type determines what can beat it.

**Bomb**:
A hand of four cards of the same rank (quads). A bomb beats **any** other hand regardless of type — it is the one exception to the "types must match" rule. Bombs themselves are ranked against each other by their shared card rank.
_Avoid_: "four of a kind" when referring to the override behaviour; use **bomb**.

**Pass**:
A turn in which a player declines to play, voluntarily or because they cannot legally beat the current top hand. Passing does not remove the player from the game; it skips their turn for this trick only.

**Trick**:
A sequence of plays starting from a fresh lead and ending when three consecutive players have passed. The trick is then "closed": its played cards are cleared from the table, and the player who made the last (un-passed) play **leads the next trick** with a hand of any type they choose.
_Avoid_: "round" (ambiguous — could mean a single deal or a trick), "hand" (already taken — a hand is what a player plays)

**Game**:
One full play-through of a shuffled deck, from the initial deal until all four players have either run out of cards or finished in 4th place. A game ends with all four players ranked 1st through 4th. A new game begins with a fresh shuffle.
_Avoid_: "round" (players say "a round" for a Game — use **Game** in code and docs), "match" (not used)

**King / Queen / Joker**:
Titles awarded by finishing position at the end of a **game**:

- **King** — 1st place (first player to empty their hand).
- **Queen** — 2nd place.
- (3rd place has no title.)
- **Joker** — 4th and last place (the player left holding cards when only one player remains).

The titles drive the inter-game **tribute** phase (see below) and determine who leads the next game (the **King** leads).

**Strategy module / tier**:
A self-contained set of bot decision functions (play, tribute-ask, tribute-return) that the dispatcher uses for a single seat. Each seat in the session has one strategy assigned. Tiers in v1: **easy** (current passive bot) and **hard** (to be designed).
_Avoid_: "difficulty level" (use **tier** in code; "difficulty" is acceptable in user-facing copy)

**Sim panel**:
A dev-only UI behind the `?sim=1` query param on the Watch route. Runs a batch of headless games synchronously, with per-seat tier assignment and an optional pinned seed for reproducibility, and reports the role distribution (King / Queen / 3rd / Joker percentages) per seat. Not part of the public route surface; not included in landing-page demos.
_Avoid_: "simulator" (implies a separate engine — it isn't, it's the same engine in a tight loop)

**Tribute**:
The card-transfer phase that occurs after a game ends and before the next game starts. Has two halves:

- **Ask phase** — the **King** names specific cards one at a time ("Joker, give me your 2♥"). If the Joker holds it, they must hand it over. If not, the miss is announced publicly. The King has an attempt cap of **4 named asks**; once they have received 2 cards _or_ exhausted 4 asks, the King's ask is done. The Queen then asks the 3rd-place player the same way for 1 card, with a cap of **2 named asks**. The cap exists specifically to prevent the King and Queen from binary-searching the lower players' full hands by exhaustive probing.
- **Return phase** — symmetric returns. The **King returns 2 cards** of their choice to the Joker, and the **Queen returns 1 card** of their choice to the 3rd-place player. The giver picks any cards from their hand — no constraint to return "lowest."

_Avoid_: "exchange" (suggests symmetric trade — it is not), "tax" (different game's term)

**Seat name**:
The UI names each of the four Seats by position: Seat 0 **North**, 1 **East**, 2 **South**, 3 **West**, and the viewer's own Seat **You**. The name belongs to the Seat, not whoever sits in it, so it reads the same for a bot and a Player. Code keeps the numeric `Seat`; only the UI says North/East/South/West.
_Avoid_: "Seat 2" in UI copy; player-like names for bots (they'd suggest an identity a Seat doesn't have)

**Rotation** (multiplayer Rooms):
When every Seat holds a human Player and someone is waiting in the queue, the **Joker** of the Game that just ended gives up their Seat to the longest-waiting queued Player before the next deal. Rotation counts whole Games, never Tricks.

- A Player who takes a Seat plays **at least 2 Games** in it. Their first Game is **protected**: finishing Joker in it doesn't rotate them out. Their second Game's result counts. For the four starting Players, Game 1's Joker stays and Game 2's Joker can rotate out, so the first Rotation happens at the deal of Game 3. The Table marks a protected Seat "Safe this Game".
- If the Joker is still protected, **nobody rotates** that Game. The queue waits; no one else leaves in the Joker's place.
- The rotated-out Player goes to the **back of the queue** automatically. From there they can leave the queue and keep watching, or leave the Room.
- The queue holds at most **8** Players (so up to 12 people take turns at one table). Once it's full, newcomers can only watch.
- The incoming Player takes the Joker's place **and pays the Joker's Tribute** from their fresh hand at the next deal. Every Game is a fresh deal, so they take over the Joker's spot at the table, never the Joker's cards.
- Rotation only applies when every Seat holds a human. While any Seat holds a bot, a queued Player takes that bot's Seat at the next deal instead (existing behaviour).
  _Avoid_: "kick", "swap" (a rotated-out Player isn't being punished; they just rejoin the queue or watch)

## Rules locked in so far

- Four players.
- Full 52-card deck, shuffled, dealt evenly (13 cards each).
- In the first **game** of a session, the player holding **3♣** plays first; the opening play has **no requirement** to contain the 3♣ — the holder may lead any legal hand. In every subsequent game, the **King** of the previous game leads, also free to play any legal hand.
- Rank order, low to high: `3 4 5 6 7 8 9 10 J Q K A 2` (so **2 is the highest single rank**, beating A).
- Suit order, low to high, used to break ties between cards of equal rank: `♣ < ♠ < ♦ < ♥`.
- Hand types: singles, pairs, triples, quads (a quad played as such is a **bomb**), straights (minimum length 3, **all one suit**), and **doubles-straights** (consecutive pairs, minimum 3 pairs / 6 cards — "doubles run" in UI copy). Full houses and flushes — **not in the game** unless added later.
- A play must be the **same hand type** as the current top hand (a single beats a single, a pair beats a pair, a straight beats a straight). The one exception: a **bomb** (quads) beats anything.
- Players may **pass** at any time on their turn, whether or not they could legally beat the current top hand. Three consecutive passes close the current **trick**: the table is cleared and the player who made the last play leads the next trick with any hand type.
- A **game** does not end when one player goes out — it continues until 1st through 4th are all determined. Finishing positions award titles (**King**, **Queen**, [3rd], **Joker**).
- Between games, a **tribute** transfers cards from the lowest-ranked players to the highest-ranked: 2 cards from Joker → King, 1 card from 3rd-place → Queen. The King then leads the next game.

### Going out mid-trick

When a player empties their hand mid-trick:

- They are immediately ranked (1st, 2nd, or 3rd in finishing order) and skipped in turn rotation for the rest of the game.
- The trick continues with the remaining active players.
- The "three consecutive passes close the trick" threshold drops to (active player count − 1) — i.e. it's "everyone else passes" regardless of how many players remain.
- If the player who just went out was also the player who made the last play of the trick, the lead for the next trick passes **clockwise** to the next active player.
- Bombs continue to behave normally — they can be played during a trick where someone has already gone out, and a player may legally go out by playing a bomb as their final hand.

### Hand comparison

For two hands of the **same type** (and, for straights, the same length), the winner is determined as:

- **Single**: higher rank wins; if ranks tie (impossible for singles in one deck since each card is unique, but the rule applies vacuously), higher suit wins.
- **Pair**: higher rank wins; if both pairs share a rank, the pair containing the higher-suited card wins. Example: `5♦5♥` beats `5♣5♠` because `5♥ > 5♠`.
- **Triple**: higher rank wins. Same-rank triples cannot coexist in one deck (only 4 cards per rank), so suit is never the deciding factor for triples.
- **Quad / bomb**: higher rank wins. Same-rank bombs are impossible.
- **Straight**: must be the **same length** as the top straight; longer straights cannot beat shorter ones and vice versa. Among same-length straights, the one with the higher top-card rank wins; if those tie in rank, the suit of the top card decides. Example: a 5-card straight ending `8♥` beats a 5-card straight ending `8♣`.
- **Doubles-straight**: same rules as straight — must match length (in pairs), higher top-pair rank wins, suit of top card breaks ties. Cannot be played to beat a straight or vice versa; the types must match.

## Example dialogue

> **Dev**: "When the **King** asks the **Joker** for the 2♥ and the Joker doesn't have it, what does the Joker do?"
> **Player**: "Nothing. They say 'don't have it' and the King has used one of their 4 asks. The 2♥ doesn't move because it isn't in the Joker's hand — it's in someone else's. The King has just publicly learned where it _isn't_."

> **Dev**: "Can a player drop a **bomb** to win a trick that was led with a single?"
> **Player**: "Yes — that's the whole point of a bomb. Types must match for everything else, but a bomb overrides any other hand, even a single 3."

## Flagged ambiguities

- **Card display in hand** (sorting, multi-select-then-play vs drag-to-arrange, mobile layout) — left as a UI implementation detail to resolve during the design pass of the app component.
- **Win condition beyond first-out**: does play continue for 2nd / 3rd / 4th place? Is there scoring? — _unresolved_.
