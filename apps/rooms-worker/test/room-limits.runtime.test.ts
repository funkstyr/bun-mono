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

it("lets only the founding guest close the Room, then closes every socket and refuses more", async () => {
  const host = await connectGuest(server, "royclose", { kind: "royalty" });
  const other = await connectGuest(server, "royclose", { kind: "royalty" });

  other.send("royalty.close_room");

  await expect(
    other.latest("room.intent_rejected", (p) => p?.["reason"] === "not_host"),
  ).resolves.toMatchObject({ kind: "room.intent_rejected" });

  host.send("royalty.close_room");

  for (const guest of [host, other]) {
    // eslint-disable-next-line no-await-in-loop -- one guest at a time
    await guest.latest("room.closed");
    // eslint-disable-next-line no-await-in-loop -- one guest at a time
    await expect(guest.closedBy()).resolves.toBe(1000);
  }

  const back = await connectGuest(server, "royclose", { kind: "royalty", secret: other.secret });

  await expect(
    back.latest("royalty.state_snapshot", (p) => p?.["closed"] !== null),
  ).resolves.toMatchObject({ payload: { closed: { gamesPlayed: 0 } } });

  back.send("royalty.claim_seat");

  await expect(
    back.latest("room.intent_rejected", (p) => p?.["reason"] === "room_closed"),
  ).resolves.toMatchObject({ kind: "room.intent_rejected" });

  back.close();
});
