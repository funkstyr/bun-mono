import { afterAll, beforeAll, expect, it } from "vitest";

import { connectGuest, startWorker } from "./harness";

const server = startWorker();

beforeAll(() => server.listen());

afterAll(() => server.close());

type Usage = { rowsRead: number; rowsWritten: number; alarmWrites: number };

type RoomEnv = { ROOM: { getByName: (name: string) => { usage: () => Promise<Usage> } } };

// What the Room's object has read and written since it woke, over RPC.
async function usageOf(slug: string): Promise<Usage> {
  const env = await server.getWorker<RoomEnv>().getEnv();

  return env.ROOM.getByName(slug).usage();
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

// The Workers Free plan allows 100k rows written and 5M read a day across
// the account. A bot move is the Room's commonest write, so its cost is kept
// in check here.
it("a bot move writes a few rows and reads no whole log", async () => {
  const slug = "roycost";
  const guest = await connectGuest(server, slug, { kind: "royalty" });

  guest.send("royalty.claim_seat");
  await guest.latest("royalty.state_snapshot", (p) => p?.["mySeat"] !== null);
  guest.send("royalty.start");
  await guest.latest("royalty.game_started");

  // Bots play the Game out once its only Player stands up.
  guest.send("royalty.release_seat");
  await guest.latest("royalty.state_snapshot", (p) => p?.["mySeat"] === null);

  const before = await usageOf(slug);
  const movesBefore = guest.all("royalty.hand_played").length + guest.all("royalty.passed").length;

  await pause(3000);

  const after = await usageOf(slug);
  const moves = guest.all("royalty.hand_played").length + guest.all("royalty.passed").length;
  const played = moves - movesBefore;

  const written = after.rowsWritten + after.alarmWrites - before.rowsWritten - before.alarmWrites;
  const read = after.rowsRead - before.rowsRead;

  // Its event and the alarm (and, once the log is full, the oldest event's
  // delete); the driver's next tick is never stored.
  expect(played).toBeGreaterThan(3);
  expect(written / played).toBeLessThanOrEqual(3);
  expect(read / played).toBeLessThan(50);

  guest.close();
});
