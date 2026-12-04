import { useCallback } from "react";

import type { RoomSocketOptions } from "@projects/room-client/room-endpoint";
import { useRoomSocket } from "@projects/room-client/use-room-socket";
import type {
  RejectionCopy,
  RoomConnection,
  RoomIntent,
} from "@projects/room-client/use-room-socket";
import type { KnownEvent } from "@projects/room-protocol/kinds";
import {
  ROYALTY_GAME_ACTION_RATE_LIMIT_COUNT,
  ROYALTY_RATE_LIMIT_WINDOW_MS,
  ROYALTY_TRIBUTE_RATE_LIMIT_COUNT,
} from "@projects/room-protocol/limits";
import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import type { Card } from "./engine";

export type RoyaltyActions = {
  claim: () => void;
  release: () => void;
  start: () => void;
  play: (cards: ReadonlyArray<Card>) => void;
  pass: () => void;
  ask: (card: Card) => void;
  giveBack: (cards: ReadonlyArray<Card>) => void;
  // The host ends the Room for everyone.
  closeRoom: () => void;
  // The host, once the Room is closed, sends everyone to the Royalty Room
  // they just opened (`nextSlug`).
  playAgain: (nextSlug: string) => void;
};

export type UseRoyaltySocket = RoyaltyActions & {
  connection: RoomConnection;
  table: StateSnapshotPayload | null;
  // Any other intent over the same socket (the Room's chat).
  send: (intent: RoomIntent) => void;
};

// What else shares the Room's socket (its chat): every event, and copy for
// its own rejections, consulted before the Royalty copy.
export type RoyaltySocketExtras = {
  onEvent?: (event: KnownEvent) => void;
  rejectionCopy?: RejectionCopy;
};

const WINDOW_SECONDS = ROYALTY_RATE_LIMIT_WINDOW_MS / 1000;

const REJECTION_COPY = new Map([
  // The send budgets, worded like chat's.
  [
    "rate_limit_game_action",
    `Slow down a bit — that's ${ROYALTY_GAME_ACTION_RATE_LIMIT_COUNT} moves in ${WINDOW_SECONDS}s.`,
  ],
  [
    "rate_limit_tribute",
    `Slow down a bit — that's ${ROYALTY_TRIBUTE_RATE_LIMIT_COUNT} tribute picks in ${WINDOW_SECONDS}s.`,
  ],
  ["not_host", "Only the host can do that."],
  ["room_closed", "This Room is closed."],
  ["invalid_next_room", "That next Room isn't one of yours."],
  ["next_room_set", "The next game is already set."],
  ["room_not_closed", "Close the Room before you play again."],
  ["next_room_unavailable", "Couldn't open the next game. Try again."],
  ["not_your_turn", "It isn't your turn yet."],
  ["not_seated", "Take a seat to play."],
  ["illegal_hand", "Those cards don't make a Hand."],
  ["illegal_move", "That Hand doesn't beat the one on the table."],
  ["cannot_pass_lead", "You're leading: play any Hand."],
  ["room_full", "Every Seat is taken."],
  ["already_seated", "You already have a Seat."],
  ["already_queued", "You're already in the queue."],
  ["queue_full", "The queue is full. You can keep watching."],
  ["already_started", "This Room has already started."],
  ["spectator_cannot_act", "Spectators can't play here."],
  ["no_game_in_progress", "No Game is being played right now."],
  ["no_tribute_in_progress", "There's no tribute right now."],
  ["not_your_ask", "It isn't your turn to ask."],
  ["no_asks_left", "Your asks are used up."],
  ["card_known", "You already know where that card is."],
  ["not_your_return", "It isn't your turn to return cards."],
  ["ask_not_done", "Finish asking before you return cards."],
  ["wrong_return_count", "Return as many cards as you received."],
  ["cards_not_held", "You can only return cards from your own hand."],
]);

function royaltyRejectionCopy(reason: string): string {
  return REJECTION_COPY.get(reason) ?? `Move rejected (${reason}).`;
}

// Plays a Royalty Room over the shared Room WebSocket. The server sends this
// viewer's Table (`royalty.state_snapshot`) on connect and after every
// change, so the latest one is the whole view. Actions are fire-and-forget:
// the next Table is the acknowledgement, and a rejection comes back as a
// toast. Pass a stable, module-level `socketOptionsFor` so the socket only
// reopens when the slug changes; callers key the component by `slug`.
export function useRoyaltySocket(
  slug: string,
  socketOptionsFor: (slug: string) => RoomSocketOptions,
  extras: RoyaltySocketExtras = {},
): UseRoyaltySocket {
  const room = useRoomSocket({
    slug,
    socketOptionsFor,
    snapshotKind: "royalty.state_snapshot",
    rejectionCopy: (reason) => extras.rejectionCopy?.(reason) ?? royaltyRejectionCopy(reason),
    ...(extras.onEvent && { onEvent: extras.onEvent }),
  });

  const { send } = room;

  const claim = useCallback(() => send({ kind: "royalty.claim_seat", payload: {} }), [send]);

  const release = useCallback(() => send({ kind: "royalty.release_seat", payload: {} }), [send]);

  const start = useCallback(() => send({ kind: "royalty.start", payload: {} }), [send]);

  const pass = useCallback(() => send({ kind: "royalty.pass", payload: {} }), [send]);

  const play = useCallback(
    (cards: ReadonlyArray<Card>) => send({ kind: "royalty.play_hand", payload: { cards } }),
    [send],
  );

  const ask = useCallback(
    (card: Card) => send({ kind: "royalty.tribute_ask", payload: { card } }),
    [send],
  );

  const giveBack = useCallback(
    (cards: ReadonlyArray<Card>) =>
      send({ kind: "royalty.tribute_return", payload: { cards: [...cards] } }),
    [send],
  );

  const closeRoom = useCallback(() => send({ kind: "royalty.close_room", payload: {} }), [send]);

  const playAgain = useCallback(
    (nextSlug: string) => send({ kind: "royalty.play_again", payload: { nextSlug } }),
    [send],
  );

  return {
    connection: room.connection,
    table: room.snapshot,
    send,
    claim,
    release,
    start,
    play,
    pass,
    ask,
    giveBack,
    closeRoom,
    playAgain,
  };
}
