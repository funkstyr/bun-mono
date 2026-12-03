import { afterAll, beforeAll, expect, it } from "vitest";

import { connectGuest, listingOnceItIs, startWorker } from "./harness";

const server = startWorker();

beforeAll(() => server.listen());

afterAll(() => server.close());

it("rebuilds a Room from its event log after the object is evicted", async () => {
  const first = await connectGuest(server, "royevict", { kind: "royalty", visibility: "public" });

  first.send("royalty.claim_seat");

  await listingOnceItIs(server, "royalty", "royevict", (r) => r?.humanSeats === 1);

  // Hibernate keeps the guest's socket open while the object's memory is lost.
  await server
    .getWorker()
    .evictDurableObject("ROOM", { name: "royevict", webSockets: "hibernate" });

  const second = await connectGuest(server, "royevict", { kind: "royalty" });

  second.send("royalty.claim_seat");

  const listed = await listingOnceItIs(server, "royalty", "royevict", (r) => r?.humanSeats === 2);

  expect(listed).toMatchObject({ humanSeats: 2, queued: 0 });

  // The hibernated socket still hears the Room after the reload.
  second.send("royalty.release_seat");

  await expect(
    first.latest("royalty.state_snapshot", (p) => Array.isArray(p?.["seats"])),
  ).resolves.toMatchObject({ kind: "royalty.state_snapshot" });

  first.close();
  second.close();
});

it("seats a returning guest in their own Seat after the object is evicted", async () => {
  const guest = await connectGuest(server, "royback", { kind: "royalty" });

  guest.send("royalty.claim_seat");

  const seated = await guest.latest("royalty.state_snapshot", (p) => p?.["mySeat"] !== null);

  await server.getWorker().evictDurableObject("ROOM", { name: "royback", webSockets: "close" });

  const back = await connectGuest(server, "royback", { kind: "royalty", secret: guest.secret });

  const again = await back.latest("royalty.state_snapshot");

  expect(again.payload?.["mySeat"]).toBe(seated.payload?.["mySeat"]);

  back.close();
});
