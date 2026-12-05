import { useCallback } from "react";

import { ChatPanel } from "@projects/room-client/chat-panel";
import {
  chatLines,
  chatRejectionCopy,
  SEAT_REQUIRED_COPY,
  useChatActions,
  useRoomChat,
} from "@projects/room-client/use-room-chat";
import type { ChatActions, RoomChat } from "@projects/room-client/use-room-chat";
import { RoyaltyRoom } from "@projects/royalty/royalty-room";
import type { RoyaltyChat } from "@projects/royalty/royalty-room";
import { useRoyaltySocket } from "@projects/royalty/use-royalty-socket";
import type { UseRoyaltySocket } from "@projects/royalty/use-royalty-socket";

import type { ChatSenders, RoomBackend, SocketOptionsFor } from "./room-backend";
import type { RoomSearch } from "./room-search";
import { RoomsUnavailable } from "./rooms-unavailable";
import { useDocumentTitle } from "./use-document-title";
import { useNextRoom } from "./use-next-room";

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
  return <LiveRoom key={slug} slug={slug} socketOptionsFor={socketOptionsFor} backend={backend} />;
}

type LiveRoomProps = {
  slug: string;
  socketOptionsFor: SocketOptionsFor;
  backend: RoomBackend;
};

// The Table, and on a backend with chat, the Room's chat beside it: one
// socket carries both. Once the host closes it, they can play again in a
// new Room and everyone can follow.
function LiveRoom({ slug, socketOptionsFor, backend }: LiveRoomProps): React.ReactElement {
  const chatSenders = backend.chat;

  const chat = useRoomChat();

  const next = useNextRoom(backend);

  const { onEvent: chatOnEvent } = chat;

  const { onEvent: nextOnEvent, playAgain: openNextRoom } = next;

  const onEvent = useCallback(
    (event: Parameters<typeof chatOnEvent>[0]) => {
      chatOnEvent(event);
      nextOnEvent(event);
    },
    [chatOnEvent, nextOnEvent],
  );

  const room = useRoyaltySocket(slug, socketOptionsFor, {
    onEvent,
    rejectionCopy: chatRejectionCopy,
  });

  const { connection, table, send, claim, release, start, play, pass, ask, giveBack } = room;

  const { closeRoom, playAgain: sendPlayAgain } = room;

  const playAgain = useCallback(() => openNextRoom(sendPlayAgain), [openNextRoom, sendPlayAgain]);

  const chatActions = useChatActions(send);

  const roomChat = roomChatOf(chatSenders, chat, table, chatActions, connection === "open");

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
      onPlayAgain={playAgain}
      playAgainPending={next.isPending}
      onJoinNextRoom={next.joinNextRoom}
      chat={roomChat}
    />
  );
}

type Table = UseRoyaltySocket["table"];

// The Room's chat for the Table, on a backend with chat: a guest Room's for its seated guests
// (only while `GUEST_ROOM_CHAT` is on: the backend offers none otherwise), a signed-in Room's for
// every Member.
function roomChatOf(
  senders: ChatSenders | undefined,
  chat: RoomChat,
  table: Table,
  actions: ChatActions,
  connected: boolean,
): RoyaltyChat | undefined {
  if (senders === undefined) {
    return undefined;
  }

  const seated = senders === "seated";
  const viewerChat = seated ? asSeatedGuest(chat, table) : chat;
  const sendBlocked = seated && seatHolderId(table) === null ? SEAT_REQUIRED_COPY : undefined;

  return {
    lines: chatLines(viewerChat),
    panel: (
      <RoomChatPanel
        chat={viewerChat}
        actions={actions}
        connected={connected}
        sendBlocked={sendBlocked}
      />
    ),
  };
}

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

// The chat's timeline and input; the Royalty Room frames it (beside the Table, or in the sheet).
function RoomChatPanel({
  chat,
  actions,
  connected,
  sendBlocked,
}: RoomChatPanelProps): React.ReactElement {
  return (
    <ChatPanel chat={chat} actions={actions} connected={connected} sendBlocked={sendBlocked}>
      <p className="text-muted-foreground border-t px-4 py-3 text-sm">
        {chat.myUserId === null ? "Sign in to chat." : "The Room is full: you can read along."}
      </p>
    </ChatPanel>
  );
}
