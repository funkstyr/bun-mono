import {
  useRoomChat,
  useChatActions,
  chatRejectionCopy,
} from "@projects/room-client/use-room-chat";
import type { ChatActions, RoomChat } from "@projects/room-client/use-room-chat";
import { useRoomSocket as useSharedRoomSocket } from "@projects/room-client/use-room-socket";
import type { RoomConnection } from "@projects/room-client/use-room-socket";
import { serverRoomSocketOptions } from "@/components/rooms/room-endpoint";

type UseChatRoomSocket = {
  status: RoomConnection;
  chat: RoomChat;
  actions: ChatActions;
};

// A chat Room on the Bun server: the shared Room socket, with every event
// folded into the Room's chat. The chat is per mount: callers key the
// component by `slug`.
export function useRoomSocket(slug: string): UseChatRoomSocket {
  const chat = useRoomChat();

  const room = useSharedRoomSocket({
    slug,
    socketOptionsFor: serverRoomSocketOptions,
    rejectionCopy: chatRejectionCopy,
    onEvent: chat.onEvent,
  });

  const actions = useChatActions(room.send);

  return { status: room.connection, chat, actions };
}
