import { describe, expect, it } from "vitest";

import type { ActorIntent } from "@projects/room-protocol/room-kind";

import { closedRoomRejection, nextRoomRejection, nextRoomToCheck } from "./next-room";

const NEXT = "Kq7mZp2rTx";

const playAgain: ActorIntent = {
  kind: "royalty.play_again",
  payload: { nextSlug: NEXT },
  intentId: "i-again",
};

const claim: ActorIntent = { kind: "royalty.claim_seat", payload: {}, intentId: "i-claim" };

const here = { slug: "slugHere1", kind: "royalty" };

describe("closedRoomRejection", () => {
  it("lets everything into an open Room", () => {
    expect(closedRoomRejection(false, claim)).toBeNull();
  });

  it("refuses everything but Play again once the Room is closed", () => {
    expect(closedRoomRejection(true, claim)).toBe("room_closed");
    expect(closedRoomRejection(true, playAgain)).toBeNull();
  });
});

describe("nextRoomToCheck", () => {
  const closedRoom = { host: "alice", closed: true, finished: false };

  it("is Play again's next Room when the host sends it to a closed Room", () => {
    expect(nextRoomToCheck(playAgain, "alice", closedRoom)).toBe(NEXT);
  });

  it("is null for anyone else's Play again: the reducer refuses them (not_host)", () => {
    expect(nextRoomToCheck(playAgain, "bob", closedRoom)).toBeNull();
  });

  it("is null while the Room is open: the reducer refuses it (room_not_closed)", () => {
    expect(nextRoomToCheck(playAgain, "alice", { ...closedRoom, closed: false })).toBeNull();
  });

  it("is null once the next Room is set: the reducer refuses it (next_room_set)", () => {
    expect(nextRoomToCheck(playAgain, "alice", { ...closedRoom, finished: true })).toBeNull();
  });

  it("is null for any other intent", () => {
    expect(nextRoomToCheck(claim, "alice", closedRoom)).toBeNull();
  });
});

describe("nextRoomRejection", () => {
  const theirs = { kind: "royalty", createdBy: "alice", closed: false };

  it("takes an open Room of the same kind the host created", () => {
    expect(nextRoomRejection(here, "alice", NEXT, theirs)).toBeNull();
  });

  it("refuses a Room that doesn't exist", () => {
    expect(nextRoomRejection(here, "alice", NEXT, null)).toBe("invalid_next_room");
  });

  it("refuses someone else's Room", () => {
    const bobs = { ...theirs, createdBy: "bob" };

    expect(nextRoomRejection(here, "alice", NEXT, bobs)).toBe("invalid_next_room");
  });

  it("refuses a Room of another kind", () => {
    const chat = { ...theirs, kind: "chat" };

    expect(nextRoomRejection(here, "alice", NEXT, chat)).toBe("invalid_next_room");
  });

  it("refuses a closed Room", () => {
    expect(nextRoomRejection(here, "alice", NEXT, { ...theirs, closed: true })).toBe(
      "invalid_next_room",
    );
  });

  it("refuses the closed Room itself", () => {
    expect(nextRoomRejection(here, "alice", here.slug, theirs)).toBe("invalid_next_room");
  });
});
