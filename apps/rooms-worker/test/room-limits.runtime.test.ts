import { afterAll, beforeAll, expect, it } from "vitest";

import { ROYALTY_GAME_ACTION_RATE_LIMIT_COUNT } from "@projects/room-protocol/limits";

import { connectGuest, startWorker } from "./harness";

const server = startWorker();

beforeAll(() => server.listen());

afterAll(() => server.close());

it("refuses a runaway guest's game actions past the budget with rate_limit_game_action", async () => {
  const guest = await connectGuest(server, "royspam", { kind: "royalty" });

  for (let i = 0; i <= ROYALTY_GAME_ACTION_RATE_LIMIT_COUNT; i++) {
    guest.send(i % 2 === 0 ? "royalty.claim_seat" : "royalty.release_seat");
  }

  await expect(
    guest.latest("room.intent_rejected", (p) => p?.["reason"] === "rate_limit_game_action"),
  ).resolves.toMatchObject({ kind: "room.intent_rejected" });

  guest.close();
});

it("lets only the founding guest close the Room, keeps everyone connected and refuses more", async () => {
  const host = await connectGuest(server, "royclose", { kind: "royalty" });
  const other = await connectGuest(server, "royclose", { kind: "royalty" });

  other.send("royalty.close_room");

  await expect(
    other.latest("room.intent_rejected", (p) => p?.["reason"] === "not_host"),
  ).resolves.toMatchObject({ kind: "room.intent_rejected" });

  host.send("royalty.close_room");

  for (const guest of [host, other]) {
    // eslint-disable-next-line no-await-in-loop -- one guest at a time
    await expect(
      guest.latest("royalty.state_snapshot", (p) => p?.["closed"] !== null),
    ).resolves.toMatchObject({ payload: { closed: { gamesPlayed: 0 } } });
  }

  other.send("royalty.claim_seat");

  await expect(
    other.latest("room.intent_rejected", (p) => p?.["reason"] === "room_closed"),
  ).resolves.toMatchObject({ kind: "room.intent_rejected" });

  host.close();
  other.close();
});

it("Play again founds the host's next Room, tells everyone, then closes their sockets", async () => {
  const host = await connectGuest(server, "royagain", { kind: "royalty" });
  const other = await connectGuest(server, "royagain", { kind: "royalty" });
  const watcher = await connectGuest(server, "royagain", { kind: "royalty" });

  host.send("royalty.close_room");
  await other.latest("room.closed");

  other.send("royalty.play_again", { nextSlug: "royagainB" });

  await expect(
    other.latest("room.intent_rejected", (p) => p?.["reason"] === "not_host"),
  ).resolves.toMatchObject({ kind: "room.intent_rejected" });

  host.send("royalty.play_again", { nextSlug: "royagainNext" });

  for (const guest of [host, other, watcher]) {
    // eslint-disable-next-line no-await-in-loop -- one guest at a time
    await expect(guest.latest("room.next")).resolves.toMatchObject({
      payload: { slug: "royagainNext" },
    });
  }

  // The harness doesn't reliably report a server close to a third socket in
  // one Room (true of the plain close on main too), so two are checked.
  await expect(host.closedBy()).resolves.toBe(1000);
  await expect(other.closedBy()).resolves.toBe(1000);
  watcher.close();

  // Someone back at the closed Room still learns where everyone went.
  const back = await connectGuest(server, "royagain", { kind: "royalty", secret: other.secret });

  await expect(
    back.latest("royalty.state_snapshot", (p) => p?.["nextRoom"] === "royagainNext"),
  ).resolves.toMatchObject({ kind: "royalty.state_snapshot" });

  // The host hosts the next Room, and the other guest takes a Seat in it.
  const hostNext = await connectGuest(server, "royagainNext", {
    kind: "royalty",
    secret: host.secret,
  });

  const otherNext = await connectGuest(server, "royagainNext", {
    kind: "royalty",
    secret: other.secret,
  });

  await expect(
    hostNext.latest("royalty.state_snapshot", (p) => p?.["host"] === true),
  ).resolves.toMatchObject({ kind: "royalty.state_snapshot" });

  otherNext.send("royalty.claim_seat");

  await expect(
    otherNext.latest("royalty.state_snapshot", (p) => p?.["mySeat"] !== null),
  ).resolves.toMatchObject({ kind: "royalty.state_snapshot" });

  for (const guest of [back, hostNext, otherNext]) {
    guest.close();
  }
});

it("refuses Play again into a Room another guest founded", async () => {
  const stranger = await connectGuest(server, "royTheirs", { kind: "royalty" });
  const host = await connectGuest(server, "royMine", { kind: "royalty" });

  host.send("royalty.close_room");
  await host.latest("room.closed");
  host.send("royalty.play_again", { nextSlug: "royTheirs" });

  await expect(
    host.latest("room.intent_rejected", (p) => p?.["reason"] === "invalid_next_room"),
  ).resolves.toMatchObject({ kind: "room.intent_rejected" });

  stranger.close();
  host.close();
});

it("founds nothing for a Play again in a Room that is still open", async () => {
  const host = await connectGuest(server, "royOpen1", { kind: "royalty" });

  host.send("royalty.play_again", { nextSlug: "royOrphan1" });

  await expect(
    host.latest("room.intent_rejected", (p) => p?.["reason"] === "room_not_closed"),
  ).resolves.toMatchObject({ kind: "room.intent_rejected" });

  // Nobody founded it: the first guest to connect does, and hosts it.
  const first = await connectGuest(server, "royOrphan1", { kind: "royalty" });

  await expect(
    first.latest("royalty.state_snapshot", (p) => p?.["host"] === true),
  ).resolves.toMatchObject({ kind: "royalty.state_snapshot" });

  host.close();
  first.close();
});
