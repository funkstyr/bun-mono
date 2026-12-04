import { afterAll, beforeAll, expect, it } from "vitest";

import { GUEST_ROOM_CHAT } from "@projects/room-protocol/features";
import { SEND_RATE_LIMIT_COUNT } from "@projects/room-protocol/limits";
import { EVENT_LOG_CAP } from "@projects/room-server/room-step";

import { connectGuest, eventually, startWorker } from "./harness";

const server = startWorker();

beforeAll(() => server.listen());

afterAll(() => server.close());

type StoredEvent = { position: number; kind: string };

// Chat in guest Rooms is behind `GUEST_ROOM_CHAT`: the chat tests run only
// while it's on, and the last checks it's refused while it's off.

type Guest = Awaited<ReturnType<typeof connectGuest>>;

type Message = Awaited<ReturnType<Guest["latest"]>>;

// The guest's rejection for `reason`, waiting for it.
function rejection(guest: Guest, reason: string) {
  return guest.latest("room.intent_rejected", (p) => p?.["reason"] === reason);
}

// A guest who has taken a Seat at `slug`'s table.
async function seatedGuest(slug: string) {
  const guest = await connectGuest(server, slug, { kind: "royalty" });

  guest.send("royalty.claim_seat");
  await guest.latest("royalty.state_snapshot", (p) => p?.["mySeat"] !== null);

  return guest;
}

it.runIf(GUEST_ROOM_CHAT)(
  "carries a seated guest's chat to every connection and their typing to the other Players",
  async () => {
    const north = await seatedGuest("roychat");
    const east = await seatedGuest("roychat");
    const spectator = await connectGuest(server, "roychat", { kind: "royalty", secret: null });

    north.send("chat.send_message", { text: "gg" });
    north.send("chat.typing_ping");

    for (const guest of [north, east, spectator]) {
      // eslint-disable-next-line no-await-in-loop -- one connection at a time
      await expect(
        guest.latest("chat.message_sent", (p) => p?.["text"] === "gg"),
      ).resolves.toMatchObject({ kind: "chat.message_sent" });
    }

    await east.latest("chat.typing");

    // The Spectator heard the message sent after the typing ping, so no
    // typing is still on its way to them.
    north.send("chat.send_message", { text: "after" });
    await spectator.latest("chat.message_sent", (p) => p?.["text"] === "after");

    expect(spectator.all("chat.typing")).toEqual([]);

    for (const guest of [north, east, spectator]) {
      guest.close();
    }
  },
);

it.runIf(GUEST_ROOM_CHAT)(
  "shows a late arrival, and a guest back after a reload, the chat so far",
  async () => {
    const slug = "roychathist";
    const north = await seatedGuest(slug);

    north.send("chat.send_message", { text: "before you came" });
    await north.latest("chat.message_sent", (p) => p?.["text"] === "before you came");

    const late = await connectGuest(server, slug, { kind: "royalty", secret: null });

    await expect(
      late.latest("chat.message_sent", (p) => p?.["text"] === "before you came"),
    ).resolves.toMatchObject({ kind: "chat.message_sent" });

    await server.getWorker().evictDurableObject("ROOM", { name: slug, webSockets: "close" });

    const back = await connectGuest(server, slug, { kind: "royalty", secret: north.secret });

    await expect(
      back.latest("chat.message_sent", (p) => p?.["text"] === "before you came"),
    ).resolves.toMatchObject({ kind: "chat.message_sent" });

    for (const guest of [late, back]) {
      guest.close();
    }
  },
);

it.runIf(GUEST_ROOM_CHAT)(
  "names a departed guest's earlier messages by their Seat to a late arrival, after an eviction too",
  async () => {
    const slug = "roychatgone";
    const north = await seatedGuest(slug);
    const east = await seatedGuest(slug);

    const seated = await east.latest("room.member_online", (p) => p?.["displayName"] === "North");
    const northId = seated.payload?.["userId"];

    north.send("chat.send_message", { text: "brb" });
    await east.latest("chat.message_sent", (p) => p?.["text"] === "brb");

    // North stands up and goes; East stays, so the Room keeps a Seat holder.
    north.send("royalty.release_seat");
    await north.latest("royalty.state_snapshot", (p) => p?.["mySeat"] === null);
    north.close();

    const named = (p: Message["payload"]) =>
      p?.["userId"] === northId && p?.["displayName"] === "North";

    const late = await connectGuest(server, slug, { kind: "royalty", secret: null });

    await expect(late.latest("room.member_online", named)).resolves.toMatchObject({
      payload: { slot: 0 },
    });

    await server.getWorker().evictDurableObject("ROOM", { name: slug, webSockets: "close" });

    const later = await connectGuest(server, slug, { kind: "royalty", secret: null });

    await expect(later.latest("room.member_online", named)).resolves.toBeDefined();
    await later.latest("chat.message_sent", (p) => p?.["text"] === "brb");

    for (const guest of [east, late, later]) {
      guest.close();
    }
  },
);

it("names each seated guest by their Seat, to newcomers and as they sit", async () => {
  const north = await seatedGuest("roynames");
  const watcher = await connectGuest(server, "roynames", { kind: "royalty", secret: null });

  await expect(
    watcher.latest("room.member_online", (p) => p?.["displayName"] === "North"),
  ).resolves.toMatchObject({ payload: { slot: 0 } });

  const east = await seatedGuest("roynames");

  await expect(
    north.latest("room.member_online", (p) => p?.["displayName"] === "East"),
  ).resolves.toMatchObject({ payload: { slot: 1, userId: expect.stringMatching(/^g-/) } });

  for (const guest of [north, east, watcher]) {
    guest.close();
  }
});

it("refuses chat from a guest without a Seat, and from a Spectator", async () => {
  const north = await seatedGuest("roynoseat");
  const unseated = await connectGuest(server, "roynoseat", { kind: "royalty" });
  const spectator = await connectGuest(server, "roynoseat", { kind: "royalty", secret: null });

  unseated.send("chat.send_message", { text: "hi" });
  unseated.send("chat.typing_ping");
  spectator.send("chat.send_message", { text: "hi" });

  await expect(rejection(unseated, "seat_required")).resolves.toBeDefined();
  await expect(rejection(spectator, "spectator_cannot_act")).resolves.toBeDefined();

  // Both of the unseated guest's intents are refused; the second may land
  // after the first rejection.
  const refused = await eventually(async () => {
    const all = unseated.all("room.intent_rejected");

    return all.length >= 2 ? all : undefined;
  });

  expect(refused).toHaveLength(2);
  expect(north.all("chat.message_sent")).toEqual([]);
  expect(north.all("chat.typing")).toEqual([]);

  for (const guest of [north, unseated, spectator]) {
    guest.close();
  }
});

it.runIf(GUEST_ROOM_CHAT)("holds a seated guest to chat's send budget", async () => {
  const north = await seatedGuest("roychatspam");

  for (let i = 0; i <= SEND_RATE_LIMIT_COUNT; i++) {
    north.send("chat.send_message", { text: `m${i}` });
  }

  await expect(rejection(north, "rate_limit_send_message")).resolves.toBeDefined();

  expect(north.all("chat.message_sent")).toHaveLength(SEND_RATE_LIMIT_COUNT);

  north.close();
});

it.runIf(GUEST_ROOM_CHAT)("refuses chat once the host has closed the Room", async () => {
  const host = await seatedGuest("roychatclose");
  const back = { kind: "royalty", secret: host.secret } as const;

  host.send("royalty.close_room");
  await host.latest("room.closed");

  const again = await connectGuest(server, "roychatclose", back);

  again.send("chat.send_message", { text: "still here?" });

  await expect(rejection(again, "room_closed")).resolves.toBeDefined();

  again.close();
});

it.runIf(GUEST_ROOM_CHAT)(
  "caps a guest Room's chat log on its own, leaving the Game's events",
  async () => {
    const slug = "roychatlog";
    const north = await seatedGuest(slug);
    const worker = server.getWorker();

    const readLog = async (): Promise<Array<StoredEvent>> => {
      const storage = await worker.getDurableObjectStorage("ROOM", { name: slug });

      return storage.exec<StoredEvent>(
        "SELECT position, json_extract(body, '$.kind') AS kind FROM event ORDER BY position",
      );
    };

    // Fill chat's log to its cap with real messages' shape, then send one more.
    const royalty = await readLog();
    const next = (royalty.at(-1)?.position ?? -1) + 1;
    const storage = await worker.getDurableObjectStorage("ROOM", { name: slug });

    await storage.exec(
      `WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < ?)
     INSERT INTO event (position, body)
     SELECT ? + i, json_object('kind', 'chat.message_sent', 'payload', json_object('text', 'm'),
       'id', 'seed-' || i, 'ts', 0, 'position', ? + i, 'from', 'g-seed', 'durable', json('true'))
     FROM n`,
      EVENT_LOG_CAP - 1,
      next,
      next,
    );

    await worker.evictDurableObject("ROOM", { name: slug, webSockets: "close" });

    const back = await connectGuest(server, slug, { kind: "royalty", secret: north.secret });

    back.send("chat.send_message", { text: "one more" });
    await back.latest("chat.message_sent", (p) => p?.["text"] === "one more");

    const log = await eventually(async () => {
      const rows = await readLog();

      return rows.length === royalty.length + EVENT_LOG_CAP ? rows : undefined;
    });

    const chat = log.filter((row) => row.kind === "chat.message_sent").map((row) => row.position);

    expect(chat).toHaveLength(EVENT_LOG_CAP);
    expect(chat[0]).toBe(next + 1);
    expect(log.slice(0, royalty.length)).toEqual(royalty);

    back.close();
  },
);

it.runIf(!GUEST_ROOM_CHAT)(
  "refuses a seated guest's chat while guest chat is off, storing nothing",
  async () => {
    const slug = "roychatoff";
    const north = await seatedGuest(slug);

    north.send("chat.send_message", { text: "hi" });

    await expect(rejection(north, "unknown_intent_kind")).resolves.toBeDefined();

    const storage = await server.getWorker().getDurableObjectStorage("ROOM", { name: slug });

    const chat = await storage.exec<StoredEvent>(
      "SELECT position, json_extract(body, '$.kind') AS kind FROM event WHERE json_extract(body, '$.kind') LIKE 'chat.%'",
    );

    expect(chat).toEqual([]);
    expect(north.all("chat.message_sent")).toEqual([]);

    north.close();
  },
);

it("hands a late arrival the newest 100 chat messages, whatever the Game wrote since", async () => {
  const slug = "roychatlate";
  const north = await seatedGuest(slug);
  const worker = server.getWorker();
  const storage = await worker.getDurableObjectStorage("ROOM", { name: slug });

  const [last] = await storage.exec<{ position: number }>(
    "SELECT max(position) AS position FROM event",
  );

  const next = (last?.position ?? -1) + 1;

  // 150 messages as chat writes them (whether or not guest chat is on now).
  await storage.exec(
    `WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < ?)
     INSERT INTO event (position, body)
     SELECT ? + i, json_object('kind', 'chat.message_sent', 'payload', json_object('text', 'm-' || i),
       'id', 'seed-' || i, 'ts', 0, 'position', ? + i, 'from', 'g-seed', 'durable', json('true'))
     FROM n`,
    149,
    next,
    next,
  );

  await worker.evictDurableObject("ROOM", { name: slug, webSockets: "close" });

  // Then the Game's own traffic, after the last message.
  const back = await connectGuest(server, slug, { kind: "royalty", secret: north.secret });

  for (let i = 0; i < 5; i++) {
    back.send("royalty.release_seat");
    // eslint-disable-next-line no-await-in-loop -- each step waits for the last
    await back.latest("royalty.state_snapshot", (p) => p?.["mySeat"] === null);
    back.send("royalty.claim_seat");
    // eslint-disable-next-line no-await-in-loop -- each step waits for the last
    await back.latest("royalty.state_snapshot", (p) => p?.["mySeat"] !== null);
  }

  const late = await connectGuest(server, slug, { kind: "royalty", secret: null });

  await late.latest("royalty.state_snapshot");

  const texts = late.all("chat.message_sent").map((m) => m.payload?.["text"]);

  expect(texts).toEqual(Array.from({ length: 100 }, (_, i) => `m-${50 + i}`));

  for (const guest of [back, late]) {
    guest.close();
  }
});
