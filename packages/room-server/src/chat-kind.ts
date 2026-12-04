import type { RoomKindModule } from "@projects/room-protocol/room-kind";

import { chatReducer } from "./chat-reducer";
import type { ChatState } from "./chat-reducer";

// Chat: Member-driven, with two throttles the host applies so the reducer
// stays pure. Messages have a per-Member send budget; typing pings are
// broadcast at most once per TYPING_DEBOUNCE_MS per Member (the client
// mirrors this to avoid wasted intents, but the server is authoritative).
const TYPING_DEBOUNCE_MS = 1500;

export const chatRoomKind: RoomKindModule<ChatState> = {
  kind: "chat",
  reducer: chatReducer,
  intentPolicy: {
    rateLimited: { intentKind: "chat.send_message", reason: "rate_limit_send_message" },
    debounced: { eventKind: "chat.typing", ms: TYPING_DEBOUNCE_MS },
  },
};
