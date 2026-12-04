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
