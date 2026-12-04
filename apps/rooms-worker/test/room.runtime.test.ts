import { afterAll, beforeAll, expect, it } from "vitest";

import { connectGuest, listingOnceItIs, startWorker } from "./harness";

// The room-server's EVENT_LOG_CAP: each kind's events a Room keeps.
const EVENT_LOG_CAP = 500;

type StoredEvent = { position: number; kind: string };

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

it("caps each kind's stored log on its own, as the Bun server does", async () => {
  const slug = "roylog";
  const guest = await connectGuest(server, slug, { kind: "royalty" });

  guest.send("royalty.claim_seat");
  await guest.latest("royalty.state_snapshot", (p) => p?.["mySeat"] !== null);

  const worker = server.getWorker();

  const readLog = async (): Promise<Array<StoredEvent>> => {
    const storage = await worker.getDurableObjectStorage("ROOM", { name: slug });

    return storage.exec<StoredEvent>(
      "SELECT position, json_extract(body, '$.kind') AS kind FROM event ORDER BY position",
    );
  };

  const royalty = await readLog();
  const next = (royalty.at(-1)?.position ?? -1) + 1;
  const seeded = EVENT_LOG_CAP + 10;

  // Another kind's events past its cap, as chat in a guest Room would write them.
  const storage = await worker.getDurableObjectStorage("ROOM", { name: slug });
  await storage.exec(
    `WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < ?)
     INSERT INTO event (position, body)
     SELECT ? + i, json_object('kind', 'chat.message_sent', 'payload', json_object('text', 'm'),
       'id', 'seed-' || i, 'ts', 0, 'position', ? + i, 'from', 'g-seed', 'durable', json('true'))
     FROM n`,
    seeded - 1,
    next,
    next,
  );

  await worker.evictDurableObject("ROOM", { name: slug, webSockets: "close" });

  const back = await connectGuest(server, slug, { kind: "royalty", secret: guest.secret });

  back.send("royalty.release_seat");
  await back.latest("royalty.state_snapshot", (p) => p?.["mySeat"] === null);

  const log = await readLog();
  const chat = log.filter((row) => row.kind === "chat.message_sent").map((row) => row.position);

  expect(chat).toHaveLength(EVENT_LOG_CAP);
  expect(chat[0]).toBe(next + seeded - EVENT_LOG_CAP);
  expect(log.slice(0, royalty.length)).toEqual(royalty);
  expect(log.at(-1)).toMatchObject({ position: next + seeded, kind: "royalty.seat_changed" });

  back.close();
});
