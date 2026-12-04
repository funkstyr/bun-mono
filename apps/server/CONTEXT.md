# Realtime rooms (iteration 2)

A generic realtime **Room** primitive, seeded by a chat feature and now the foundation for Royalty multiplayer (PRD #50). Chat was the vehicle; the primitive is the goal.

**Status: built.** The Room runtime is a server-authoritative actor on Bun WebSockets (ADR-0007), not PartyKit — only `partysocket` is used, on the web client, for reconnect/queue ergonomics. Signed-out guests play `tictactoe` and `royalty` Rooms on a Cloudflare twin of the actor, with the same protocol and reducers (ADR-0010). Code homes:

- `packages/room-protocol` — intent/event envelopes, per-kind payload schemas, limits
- `packages/room-server` — the Room actor, registry, presence, persistence, WS upgrade, the `chat` kind; game kinds (`RoomKindModule`s) live in their game packages (`@projects/royalty/room`, `@projects/tic-tac-toe/room`) and the hosts register them
- `packages/room-client` — the shared browser client: `useRoomSocket`, `ConnectionBadge`, socket options and guest helpers, Lobby and Quick match hooks
- `packages/api` — the oRPC `room` router (`src/routers/room.ts`): create, list and leave Rooms for signed-in Members
- `apps/server` — mounts `WS /ws/room/:slug` and the oRPC routers
- `apps/rooms-worker` — guest Rooms on Cloudflare Durable Objects (`WS /ws/room/:slug`), plus the Lobby and Quick match
- `packages/game-shell` — the tic-tac-toe and Royalty Room pages (open a Room, Lobby UI, live Room) both apps render, behind a `RoomBackend` each app supplies
- `apps/web` — the Chat Room page (its `use-room-socket` hook and chat components come from `@projects/room-client`), and thin tic-tac-toe and Royalty Room routes (Bun server, or the rooms-worker when `VITE_ROOM_HOST` is set)
- `apps/static` — the GitHub Pages site's thin tic-tac-toe and Royalty guest-Room routes, on the rooms-worker

## Language

**Room**:
A realtime container — one server-side Room actor, addressed by slug — that holds a bounded set of acting participants and an unbounded set of observers. The unit of broadcast: events published in a Room are delivered to every connection attached to it. Rooms are addressable (each has a stable ID).
_Avoid_: "channel" (collides with chat-app conventions), "session" (already taken — `currentSession` is the localStorage blob for single-player [[royalty]]).

**Member**:
An authenticated participant in a Room. Has a stable `userId` (via better-auth), can publish events, and occupies one of the Room's bounded acting slots. Cap: **4 Members per Room**, except a Royalty Room, which admits **12** (4 Seats plus a full queue of 8, see [[royalty]] **Rotation**). A Member's slot survives reconnection; closing a tab does not free the slot.
_Avoid_: "user" (too generic; a `User` is the auth-layer concept that exists independently of any Room), "participant" (acceptable in prose, but **Member** is the code term).

**Spectator**:
An anonymous connection attached to a Room. Receives broadcasts but cannot publish. Has only a transient connection ID — no stable identity, no slot, no presence across reconnects. **No cap.**
_Avoid_: "guest" (collides with auth conventions), "viewer" (acceptable in UI copy, but **Spectator** is the code term), "lurker" (informal).

**Player** (refinement of existing term):
Reserved for **[[royalty]] seat-holders**. A Player is either a bot or a Member who has taken a Royalty seat. Every Player is in a Room; not every Member in a Room is a Player (a Member may be in a chat-only Room, or in a Royalty Room without yet claiming a seat). Bots are Players but never Members.

**Intent**:
Something a client _asks_ the Room to do. Sent client → server. Carries no authoritative facts (no id, no timestamp, no `from` — the server fills those in). Examples: `send_message`, `claim_seat`, `play_hand`. May be rejected by the Room or its reducer.
_Avoid_: "command" (collides with CQRS conventions and is overloaded), "request" (already taken by HTTP).

**Event**:
Something the Room _announces happened_. Emitted server → all attached connections (Members and Spectators). Carries server-assigned facts (`id`, `ts`, `from`) and is the authoritative record of what occurred. Every event in a Room has a monotonic position. Examples: `message_sent`, `seat_claimed`, `hand_played`.
_Avoid_: "broadcast" (implies the mechanism, not the meaning), "message" (reserved — a `Message` is a specific chat-kind event).

**Visibility**:
Whether a Room can be discovered: `private` (reached only by its link) or `public` (listed in the **Lobby** while waiting for a player). Chosen by whoever founds the Room and fixed from then on. Absent means `private`. Guest Rooms on the Cloudflare rooms-worker only, for now.
_Avoid_: "passcode" / "password" (a private Room's unguessable slug already keeps uninvited people out), "unlisted" (acceptable in UI copy; **private** is the code term).

**Lobby**:
The directory of public Rooms waiting for a player: one Durable Object on the rooms-worker, read with `GET /lobby?kind=`. UI copy calls it "Open games".
_Avoid_: "matchmaker" (the Lobby only lists; picking a Room is the client's job), "room list".

**Listing**:
One public Room's entry in the Lobby: its slug, kind, when it was listed and when it was last confirmed. For a Royalty Room it also carries how many Seats hold humans and how many Players are queued, so Open games can show the table's fill (four seat icons, shaded per Player) and a waiting count, and people can filter out full tables. Carries nothing about who opened it: no player id, no guest secret, no free text.

A Royalty Room stays listed while it has a free bot Seat **or** room in its queue (see [[royalty]] **Rotation**). **Quick match** only places people in Rooms with a free bot Seat; it never puts anyone in a queue.

## Rules locked in so far

- **Join model:** a Room is reached by a URL with an **opaque slug** (~10 URL-safe chars), which is unguessable, so a link is all a private Room needs (no passcodes). Guest Rooms on the rooms-worker may instead be founded **public**, which lists them in the **Lobby** until another guest joins (PRD #88). Signed-in Rooms on the Bun server have no discovery yet, and chat Rooms never get discovery. No DM directory.
- **Caps:** up to **4 Members per Room**; a Royalty Room admits **12** so signed-in Players can fill its queue behind a full table. The cap is per Room kind. **Spectators are uncapped.**
- **Identity for joining:** signed-in opens the URL → joins as a Member (if a slot is free; otherwise as a Spectator). Signed-out opens the URL → joins as a Spectator. The signed-out → signed-in upgrade path promotes a Spectator to a Member if a slot is free at upgrade time.
- **Member slot persistence:** a Member's slot is held through disconnect. Slot auto-releases after **24 hours of inactivity** with no reconnect. While disconnected-but-held, the Member is still listed in the Room and shown to others with an **offline marker** — they do not vanish from the roster (this is required so that Royalty multiplayer can hold a seat through a tab-crash or overnight pause without leaking the existence of an absent player).
- **Server authority:** the server is the authoritative source of what happened in a Room. Clients submit **intents**; the server validates and emits **events**. Clients never "publish" facts directly — there is no peer-broadcast. Spectators and Members receive **identical broadcasts** in v1; per-Room-kind reducers are responsible for any payload redaction (e.g., Royalty hides each Player's hand from non-owners before emission).
- **Spectator visibility (v1):** Spectators see message/event history, the Member list (with online/offline markers), and a Spectator count. Spectators do **not** see typing indicators or any private payload. Member display names are visible to Spectators; whether real names or handles is determined by the auth layer's user profile. A Member who renames themselves (`account.updateProfile`) is renamed live in every Room of theirs the server has in memory (transient `room.member_renamed`): rosters and their earlier messages take the new name, with no reconnect. A Room not in memory reads the new name when it next loads. Guest Rooms never send it: guests are named by Seat.
- **Memberships per User (soft cap):** a User can be a Member of at most **10 open Rooms** at one time; a closed Room no longer counts and drops out of the User's Room list. Creating or joining an 11th surfaces a prompt to leave one first. Prevents Room-graveyard accumulation without blocking normal use. Creating a Room auto-joins the creator into slot 0.
- **Two broadcast lanes:** every event kind is marked **durable** or **transient** in the protocol. **Durable** events are written to the Room's event log and replayed to any newly-attached connection (so the latest state is visible on reconnect or first arrival) — examples: `chat.message_sent`, future `royalty.hand_played`. **Transient** events are broadcast to currently-attached connections only and never stored — examples: `chat.typing`, future `royalty.thinking`. The same intent/event envelope shape is used for both lanes. The durable log keeps each kind's newest 500 events on its own (chat can't push out a Game), with the host's `room.*` events counted against the Room's own kind and `room.closed` kept for good.
- **Chat in a Royalty Room:** a Royalty Room on the Bun server also takes `chat.*` intents, over the socket the Game is played on, under the same rules as a Chat Room (Members send, Spectators read, typing hidden from Spectators, the same send budget). Any other kind's intent is refused as `unknown_intent_kind`.
- **Chat in a guest Royalty Room (seated guests only; off while `GUEST_ROOM_CHAT` is):** a guest Royalty Room on the rooms-worker takes the same `chat.*` intents, with the same send budget and typing debounce. Guests have no accounts, so a **Seat** is what lets one chat: a guest holding a Seat sends messages and typing; everyone else (a guest watching or queued, or a Spectator with no guest secret) reads the messages (the newest 100 are replayed to anyone arriving, as on the Bun server) but can't send, and doesn't see typing. A guest without a Seat is refused with `seat_required` ("Take a Seat to chat"), and their chat input is disabled with that explanation; a Spectator with no secret is refused with `spectator_cannot_act`, as for every intent. Chat names a guest by their Seat ("North", "East", "South", "West"), as the Table does: the rooms-worker announces each seated guest's Seat name on `room.member_online` when they sit and to every newcomer, and also names to a newcomer each guest who wrote some of the chat history they're shown but has since left, by the Seat they last wrote from. The rule lives in the rooms-worker's intent check (`guestIntentRejection` → `apps/rooms-worker/src/guest-chat.ts`), not in the kind: the Bun server lets every Member chat, seated or not. The `chat` Room kind (Chat Rooms) stays on the Bun server.
- **A Royalty Seat has a shorter clock than the Member slot:** a Player whose last connection closes keeps their Seat or queue spot for **30 seconds** (the Game waits on their turn); after that a bot takes the Seat, or they leave the queue. They remain a Member for the 24h TTL and can claim again. Same rule on the Bun server and the rooms-worker.
- **Closing a Room:** the Room's host (whoever created it: the signed-in creator on the Bun server, the founding guest on the rooms-worker) may close a Royalty Room for good. Every connection gets the closing broadcast and its session summary and stays attached, read-only; the Room refuses everything after that, chat included, except the host's Play again, and leaves the Lobby. It frees its Members' Membership-cap slots. Nobody else can close it.
- **Play again:** from the session summary, the host of a closed Royalty Room opens a new Royalty Room (a create call on the Bun server; on the rooms-worker the closed Room founds it for them) and the closed Room records it, once, as its **next Room** (durable `room.next`, never pruned). Every viewer, now or on reconnecting later, sees "Join the next game", which takes them there: a Member or guest can take a Seat as usual, a Spectator watches. The next Room must be an open Room of the same kind that the host created. Once it is recorded, the closed Room closes every connection.
- **Send budgets:** each Member has a rolling per-Room budget per kind of action, generous enough that only a runaway client meets it: 5 chat messages, 30 Royalty game actions (take or leave a Seat, deal, play, pass, close) and 10 tribute asks or returns, each per 10 seconds. The Room's own bot moves never count. Both hosts enforce them.
- **24h TTL is a _disconnect_ clock:** the 24-hour Member-slot timer runs only while the Member has no active connection. Any active WebSocket connection holds the slot indefinitely; the clock resets to zero on every reconnect. The slot's `last_seen_at` is the timestamp of the most recent disconnect.
