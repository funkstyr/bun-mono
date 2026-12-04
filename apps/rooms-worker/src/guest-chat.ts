import type { EventEnvelope } from "@projects/room-protocol/envelope";
import { broadcastToSpectators, isEventKind } from "@projects/room-protocol/kinds";
import type { IntentPolicy, SeatHolder } from "@projects/room-protocol/room-kind";
import { debouncedEventGoesOut } from "@projects/room-server/debounce";
import type { DebounceState } from "@projects/room-server/debounce";
import { kindOf } from "@projects/room-server/room-step";

// Chat in a guest Room: only a guest holding a Seat may send it (messages
// and typing); everyone else, Spectators and queued guests alike, reads
// along. Guests have no accounts, so a Seat is what makes one a Player.

// What a connection is sent of the chat so far when it attaches: the newest
// messages, as many as a Room snapshot carries on the Bun server.
export const CHAT_HISTORY = { kind: "chat.message_sent", limit: 100 } as const;

// The rejection a guest without a Seat gets for a chat intent.
export const SEAT_REQUIRED = "seat_required";

// Why a guest's chat intent is refused, or null. `holdsSeat` is null in a
// kind without Seats, which takes no chat: its reducer refuses it.
export function chatRejection(intentKind: string, holdsSeat: boolean | null): string | null {
  if (kindOf(intentKind) !== "chat" || holdsSeat === null) {
    return null;
  }

  return holdsSeat ? null : SEAT_REQUIRED;
}

// Whether a connection gets an event: typing goes only to those who can chat
// (as it skips Spectators on the Bun server); everything else to everyone.
export function receivesEvent(eventKind: string, canChat: boolean): boolean {
  return canChat || !isEventKind(eventKind) || broadcastToSpectators[eventKind];
}

// A step's events without the sender's debounced event (typing) when one
// already went out inside its window, as the Bun actor drops it.
export function debounced(
  events: ReadonlyArray<EventEnvelope>,
  policy: IntentPolicy["debounced"],
  state: DebounceState,
  fromUserId: string,
  now: number,
): Array<EventEnvelope> {
  return events.filter(
    (event) =>
      policy === undefined ||
      event.kind !== policy.eventKind ||
      debouncedEventGoesOut(state, fromUserId, policy.ms, now),
  );
}

// The Seat holders whose name everyone should hear (on `room.member_online`):
// a guest who just took a Seat, or moved to another. Guests have no display
// names, so chat names them by their Seat, as the table does.
export function seatNamesToAnnounce(
  before: ReadonlyArray<SeatHolder>,
  after: ReadonlyArray<SeatHolder>,
): Array<SeatHolder> {
  return after.filter(
    (holder) => !before.some((b) => b.userId === holder.userId && b.name === holder.name),
  );
}

// The authors of a step's chat messages whose Seat name the Room must store
// (`remembered` is what it has): one it has none for, or one under another
// Seat. Stored, a departed guest's name still reaches someone who arrives
// after they left (`historyNamesToAnnounce`), even after an eviction.
export function authorNamesToRemember(
  events: ReadonlyArray<EventEnvelope>,
  holders: ReadonlyArray<SeatHolder>,
  remembered: ReadonlyMap<string, SeatHolder>,
): Array<SeatHolder> {
  const authors = new Set(
    events.flatMap((event) => (event.kind === CHAT_HISTORY.kind ? [event.from] : [])),
  );

  return holders.filter(
    (holder) => authors.has(holder.userId) && remembered.get(holder.userId)?.name !== holder.name,
  );
}

// The names a newcomer hears beside the chat history (`authors`, its
// messages' senders): each author who holds no Seat now, by the Seat they
// last wrote from. The Seat holders are named on their own.
export function historyNamesToAnnounce(
  authors: ReadonlyArray<string | null>,
  remembered: ReadonlyMap<string, SeatHolder>,
  holders: ReadonlyArray<SeatHolder>,
): Array<SeatHolder> {
  const seated = new Set(holders.map((holder) => holder.userId));

  return [...new Set(authors)].flatMap((author) => {
    const name = author === null || seated.has(author) ? undefined : remembered.get(author);

    return name === undefined ? [] : [name];
  });
}
