import { afterAll, beforeAll, expect, it } from "vitest";

import { connectGuest, eventually, listingOnceItIs, quickMatch, startWorker } from "./harness";

const server = startWorker();

beforeAll(() => server.listen());

afterAll(() => server.close());

it("offers a Royalty table to Quick match until all four Seats are human", async () => {
  const founder = await connectGuest(server, "royquick", { kind: "royalty", visibility: "public" });

  founder.send("royalty.claim_seat");

  await listingOnceItIs(server, "royalty", "royquick", (r) => r?.humanSeats === 1);

  expect(await quickMatch(server, "royalty")).toBe("royquick");

  const others = await Promise.all(
    [1, 2, 3].map(() => connectGuest(server, "royquick", { kind: "royalty" })),
  );

  for (const guest of others) {
    guest.send("royalty.claim_seat");
  }

  await listingOnceItIs(server, "royalty", "royquick", (r) => r?.humanSeats === 4);

  expect(
    await eventually(async () =>
      (await quickMatch(server, "royalty")) === null ? null : undefined,
    ),
  ).toBeNull();

  for (const guest of [founder, ...others]) {
    guest.close();
  }
});
