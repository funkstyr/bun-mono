// Per-User soft cap on `room_member` rows. A pre-existing User over the
// cap is grandfathered in; they just can't join or create more.
export const MEMBERSHIP_CAP = 10;

// Per-Member-per-Room send-message rate limit. Five sends in any rolling
// 10s window pass; a sixth in the same window is rejected with
// `rate_limit_send_message`. Exported here so the web client can quote
// the same numbers in its rate-limit toast copy.
export const SEND_RATE_LIMIT_COUNT = 5;
export const SEND_RATE_LIMIT_WINDOW_MS = 10_000;

// Royalty's per-Player intent budgets, generous enough that only a runaway
// client meets them. Game actions (claim, release, start, play, pass, close)
// share one: a Player acts about once a turn. The tribute's asks and returns
// share another, sized for the King's 4 asks and 2 returns with room to spare.
// Rejected with `rate_limit_game_action` / `rate_limit_tribute`. Bot ticks
// come from the Room itself and are never counted.
export const ROYALTY_GAME_ACTION_RATE_LIMIT_COUNT = 30;
export const ROYALTY_TRIBUTE_RATE_LIMIT_COUNT = 10;
export const ROYALTY_RATE_LIMIT_WINDOW_MS = 10_000;

// A Room's snapshot hands a newcomer each event kind's newest events (the
// Room's own `room.*`, its game's, and chat), so a busy game can't crowd the
// chat out. A Room carries at most those three kinds.
export const SNAPSHOT_EVENTS_PER_KIND = 100;
export const SNAPSHOT_EVENT_LIMIT = 3 * SNAPSHOT_EVENTS_PER_KIND;

// Members a Room admits; past this, a signed-in User attaches as a Spectator.
export const ROOM_MEMBER_CAP = 4;

// Most Players a Royalty Room's queue holds: with 4 Seats, up to 12 people
// take turns at one table. Past this, a claim is refused with `queue_full`.
export const ROYALTY_QUEUE_CAP = 8;

// A Royalty Room admits a Member for every Seat and every queue spot, so a
// full table can still fill its queue with signed-in Players.
export const ROYALTY_MEMBER_CAP = 4 + ROYALTY_QUEUE_CAP;

// How long a Player who holds a Seat or a queue spot may be gone (every
// connection closed) before the Room frees it, so one closed tab can't stall
// a Game or hold up the queue. Both hosts use it.
export const VACATE_GRACE_MS = 30_000;
