import { ChatPanel } from "@projects/room-client/chat-panel";
import {
  chatRejectionCopy,
  SEAT_REQUIRED_COPY,
  useChatActions,
  useRoomChat,
} from "@projects/room-client/use-room-chat";
import type { ChatActions, RoomChat } from "@projects/room-client/use-room-chat";
import { RoyaltyRoom } from "@projects/royalty/royalty-room";
import { useRoyaltySocket } from "@projects/royalty/use-royalty-socket";
import type { UseRoyaltySocket } from "@projects/royalty/use-royalty-socket";

import type { ChatSenders, RoomBackend, SocketOptionsFor } from "./room-backend";
import type { RoomSearch } from "./room-search";
import { RoomsUnavailable } from "./rooms-unavailable";
import { useDocumentTitle } from "./use-document-title";

type RoyaltyRoomPageProps = {
  slug: string;
  search: RoomSearch;
  backend: RoomBackend | undefined;
};

// A live Royalty table. Not auth-gated: anyone with the link watches; a
// Member (or guest, on the rooms-worker) can take an open Seat or queue.
export function RoyaltyRoomPage({
  slug,
  search,
  backend,
}: RoyaltyRoomPageProps): React.ReactElement {
  useDocumentTitle("Royalty online");

  if (backend === undefined) {
    return <RoomsUnavailable kind="royalty" />;
  }

  const socketOptionsFor = backend.socketOptionsFor("royalty", search.visibility);

  // Keyed so moving to another Room starts its socket, Table and chat fresh.
  return (
    <LiveRoom
      key={slug}
      slug={slug}
      socketOptionsFor={socketOptionsFor}
      chatSenders={backend.chat}
    />
  );
}

type LiveRoomProps = {
  slug: string;
  socketOptionsFor: SocketOptionsFor;
  chatSenders: ChatSenders | undefined;
};

// The Table, and on a backend with chat, the Room's chat beside it: one
// socket carries both.
function LiveRoom({ slug, socketOptionsFor, chatSenders }: LiveRoomProps): React.ReactElement {
  const chat = useRoomChat();

  const { connection, table, send, claim, release, start, play, pass, ask, giveBack, closeRoom } =
    useRoyaltySocket(slug, socketOptionsFor, {
      onEvent: chat.onEvent,
      rejectionCopy: chatRejectionCopy,
    });

  const chatActions = useChatActions(send);

  return (
    <RoyaltyRoom
      table={table}
      connection={connection}
      onClaim={claim}
      onRelease={release}
      onStart={start}
      onPlay={play}
      onPass={pass}
      onAsk={ask}
      onReturn={giveBack}
      onCloseRoom={closeRoom}
    >
      {chatSenders === "members" ? (
        <RoomChatPanel chat={chat} actions={chatActions} connected={connection === "open"} />
      ) : null}

      {chatSenders === "seated" ? (
        <RoomChatPanel
          chat={asSeatedGuest(chat, table)}
          actions={chatActions}
          connected={connection === "open"}
          sendBlocked={seatHolderId(table) === null ? SEAT_REQUIRED_COPY : undefined}
        />
      ) : null}
    </RoyaltyRoom>
  );
}

type Table = UseRoyaltySocket["table"];

// The guest's player id while they hold a Seat at the Table, else null.
function seatHolderId(table: Table): string | null {
  const mySeat = table?.mySeat ?? null;
  const occupant = table === null || mySeat === null ? null : table.seats[mySeat]?.occupant;

  return occupant?.kind === "human" ? occupant.userId : null;
}

// A guest Room sends no Room snapshot, so who the chat's "me" is comes from
// the Table: the guest in their Seat (whose own typing isn't shown to them).
function asSeatedGuest(chat: RoomChat, table: Table): RoomChat {
  return { ...chat, myUserId: chat.myUserId ?? seatHolderId(table) };
}

type RoomChatPanelProps = {
  chat: RoomChat;
  actions: ChatActions;
  connected: boolean;
  sendBlocked?: string | undefined;
};

function RoomChatPanel({
  chat,
  actions,
  connected,
  sendBlocked,
}: RoomChatPanelProps): React.ReactElement {
  return (
    <section aria-label="Room chat" className="flex h-80 flex-col rounded-lg border">
      <h2 className="border-b px-4 py-2 text-sm font-medium">Chat</h2>

      <ChatPanel chat={chat} actions={actions} connected={connected} sendBlocked={sendBlocked}>
        <p className="text-muted-foreground border-t px-4 py-3 text-sm">
          {chat.myUserId === null ? "Sign in to chat." : "The Room is full: you can read along."}
        </p>
      </ChatPanel>
    </section>
  );
}
