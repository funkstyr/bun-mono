import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { connectGuest, listingOnceItIs, startWorker } from "./harness";

const server = startWorker();

beforeAll(() => server.listen());

afterAll(() => server.close());

describe("a public Royalty table in the Lobby", () => {
  it("is listed with its seat fill, which follows guests sitting and queueing", async () => {
    const founder = await connectGuest(server, "royfill", {
      kind: "royalty",
      visibility: "public",
    });

    founder.send("royalty.claim_seat");

    const first = await listingOnceItIs(server, "royalty", "royfill", (r) => r?.humanSeats === 1);

    const others = await Promise.all(
      [1, 2, 3, 4].map(() => connectGuest(server, "royfill", { kind: "royalty" })),
    );

    for (const guest of others) {
      guest.send("royalty.claim_seat");
    }

    const full = await listingOnceItIs(server, "royalty", "royfill", (r) => r?.queued === 1);

    expect(full).toMatchObject({ humanSeats: 4, queued: 1, waitingSince: first?.waitingSince });

    for (const guest of [founder, ...others]) {
      guest.close();
    }
  });

  it("is delisted once every guest has left", async () => {
    const founder = await connectGuest(server, "roygone", {
      kind: "royalty",
      visibility: "public",
    });

    founder.send("royalty.claim_seat");

    await listingOnceItIs(server, "royalty", "roygone", (r) => r !== undefined);

    founder.close();

    expect(await listingOnceItIs(server, "royalty", "roygone", (r) => r === undefined)).toBeNull();
  });

  it("keeps its fill when an older Lobby without the fill columns is reloaded", async () => {
    const worker = server.getWorker();
    const sql = await worker.getDurableObjectStorage("LOBBY", { name: "lobby" });

    await sql.exec("ALTER TABLE listing DROP COLUMN human_seats");
    await sql.exec("ALTER TABLE listing DROP COLUMN queued");
    await worker.evictDurableObject("LOBBY", { name: "lobby" });

    const founder = await connectGuest(server, "royold", { kind: "royalty", visibility: "public" });

    founder.send("royalty.claim_seat");

    const listed = await listingOnceItIs(server, "royalty", "royold", (r) => r?.humanSeats === 1);

    expect(listed).toMatchObject({ humanSeats: 1, queued: 0 });

    founder.close();
  });
});

describe("a public tic-tac-toe Room in the Lobby", () => {
  it("is listed while its creator waits alone, and delisted when a second guest joins", async () => {
    const creator = await connectGuest(server, "tttwait", {
      kind: "tictactoe",
      visibility: "public",
    });

    expect(
      await listingOnceItIs(server, "tictactoe", "tttwait", (r) => r !== undefined),
    ).toMatchObject({
      slug: "tttwait",
    });

    const opponent = await connectGuest(server, "tttwait", { kind: "tictactoe" });

    expect(
      await listingOnceItIs(server, "tictactoe", "tttwait", (r) => r === undefined),
    ).toBeNull();

    creator.close();
    opponent.close();
  });

  it("is never listed when founded private", async () => {
    const creator = await connectGuest(server, "tttpriv", { kind: "tictactoe" });

    await creator.latest("tictactoe.state_snapshot");

    expect(await listingOnceItIs(server, "tictactoe", "tttpriv", () => true)).toBeNull();

    creator.close();
  });
});
