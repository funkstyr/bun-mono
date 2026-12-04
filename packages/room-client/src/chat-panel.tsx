import type { JSX, ReactNode } from "react";

import { MessageInput } from "./chat/message-input";
import { MessageList } from "./chat/message-list";
import { TypingIndicator } from "./chat/typing-indicator";
import type { ChatActions, RoomChat } from "./use-room-chat";

type ChatPanelProps = {
  chat: RoomChat;
  actions: ChatActions;
  // Whether the Room's socket is open; the input waits for it.
  connected: boolean;
  // Why this viewer can't send yet, though they read along (a guest without
  // a Seat): the input stays, disabled, and says so.
  sendBlocked?: string | undefined;
  // What a Spectator sees in place of the input.
  children: ReactNode;
};

// A Room's chat: the timeline, then who's typing and the input for a
// Member, or `children` for a Spectator. Fills its container's
// height; the timeline scrolls.
export function ChatPanel({
  chat,
  actions,
  connected,
  sendBlocked,
  children,
}: ChatPanelProps): JSX.Element {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <MessageList timeline={chat.timeline} displayNamesByUserId={chat.displayNamesByUserId} />

      {chat.myRole === "spectator" ? (
        children
      ) : (
        <>
          <TypingIndicator
            typingUserIds={chat.typingUserIds}
            displayNamesByUserId={chat.displayNamesByUserId}
            myUserId={chat.myUserId}
          />

          <MessageInput
            onSend={actions.sendMessage}
            onTyping={actions.sendTypingPing}
            disabled={!connected}
            blockedReason={sendBlocked}
          />
        </>
      )}
    </div>
  );
}
