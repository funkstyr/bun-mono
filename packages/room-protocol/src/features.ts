// Feature flags for Rooms, flipped in code and shipped with a deploy (never
// at runtime), so every host and client built from one commit agrees.

// Chat in guest Royalty Rooms on the rooms-worker. Off: each message is a
// Durable Object write, and the Workers Free plan allows 100k a day across
// the account. The worker hosts Royalty without chat (chat intents are
// refused as `unknown_intent_kind`) and the guest Room page shows no chat
// panel. Signed-in Rooms on the Bun server always have chat.
export const GUEST_ROOM_CHAT: boolean = false;
