import { expect, test } from "@playwright/test";

import { GUEST_ROOM_CHAT } from "@projects/room-protocol/features";

import { expectNoSeriousA11yViolations } from "../a11y";
import { expectNoHorizontalOverflow } from "../phone/layout";
import { guests, newRoomSlug, playTributeUntilDealt, playUntilGameEnds } from "./guests";

test("two guests sit, bots fill the rest, and the Game is played to the end", async ({
  browser,
}) => {
  test.setTimeout(180_000);

  const slug = newRoomSlug();
  const [alice, bob] = await guests(browser, 2);

  if (alice === undefined || bob === undefined) {
    throw new Error("no guests");
  }

  for (const page of [alice, bob]) {
    await page.goto(`royalty/m/${slug}`);
    await page.getByRole("button", { name: "Take a seat" }).click();
    await expect(page.getByText(/^You're in the (North|East|South|West) Seat\./)).toBeVisible();
  }

  await alice.getByRole("button", { name: "Deal the first Game" }).click();

  for (const page of [alice, bob]) {
    await expect(page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option")).toHaveCount(
      13,
    );
  }

  await expect(alice.getByText("Bot", { exact: true })).toHaveCount(2);

  await playUntilGameEnds([alice, bob], Date.now() + 150_000);

  await expect(bob.getByText("Next Game starting…")).toBeVisible();
});

test("a fifth guest at a full table joins the queue and sees their place", async ({ browser }) => {
  const slug = newRoomSlug();
  const pages = await guests(browser, 5);
  const seated = pages.slice(0, 4);
  const fifth = pages[4];

  if (fifth === undefined) {
    throw new Error("no fifth guest");
  }

  for (const page of seated) {
    await page.goto(`royalty/m/${slug}`);
    await page.getByRole("button", { name: "Take a seat" }).click();
    await expect(page.getByText(/^You're in the (North|East|South|West) Seat\./)).toBeVisible();
  }

  await fifth.goto(`royalty/m/${slug}`);
  await expect(fifth.getByText("Every Seat is taken.", { exact: false })).toBeVisible();

  await fifth.getByRole("button", { name: "Join queue" }).click();

  await expect(fifth.getByText("You're #1 in the queue for a Seat.")).toBeVisible();
  await expect(fifth.getByRole("button", { name: "Leave queue" })).toBeVisible();
});

test("a public table shows its seat fill in Open games, and Hide full tables hides it when full", async ({
  browser,
}) => {
  const slug = newRoomSlug();
  const pages = await guests(browser, 5);
  const seated = pages.slice(0, 4);
  const looking = pages[4];
  const founder = seated[0];

  if (looking === undefined || founder === undefined) {
    throw new Error("no guests");
  }

  // Opening a public Room is going to it with ?visibility=public.
  await founder.goto(`royalty/m/${slug}?visibility=public`);
  await founder.getByRole("button", { name: "Take a seat" }).click();

  await looking.goto("royalty/m");

  const row = looking.getByRole("listitem").filter({
    has: looking.locator(`a[href$="/royalty/m/${slug}"]`),
  });

  await expect(row.getByText("1 of 4 Seats taken")).toBeVisible({ timeout: 15_000 });

  for (const page of seated.slice(1)) {
    await page.goto(`royalty/m/${slug}`);
    await page.getByRole("button", { name: "Take a seat" }).click();
    await expect(page.getByText(/^You're in the (North|East|South|West) Seat\./)).toBeVisible();
  }

  await expect(row.getByText("4 of 4 Seats taken")).toBeVisible({ timeout: 15_000 });
  await expect(row.getByRole("link", { name: "Watch" })).toBeVisible();

  await looking.getByRole("switch", { name: "Hide full tables" }).click();

  await expect(row).toHaveCount(0);
});

test("a public Room opened through Room options is listed in Open games", async ({ browser }) => {
  const [host, looking] = await guests(browser, 2);

  if (host === undefined || looking === undefined) {
    throw new Error("no guests");
  }

  await host.goto("royalty/m");
  await host.getByRole("button", { name: "Room options" }).click();
  await host.getByRole("radio", { name: "Public" }).click();
  await host.getByRole("button", { name: "Open a public Room" }).click();

  await expect(host).toHaveURL(/\/royalty\/m\/\w+\?visibility=public$/);
  await expect(host.getByRole("button", { name: "Take a seat" })).toBeVisible();

  const slug = new URL(host.url()).pathname.split("/").at(-1);

  await looking.goto("royalty/m");

  await expect(looking.locator(`a[href$="/royalty/m/${slug}"]`)).toBeVisible({ timeout: 15_000 });
});

test("after Game 1 the table holds the tribute, which everyone watches, before Game 2 is dealt", async ({
  browser,
}) => {
  test.setTimeout(240_000);

  const slug = newRoomSlug();
  const [alice] = await guests(browser, 1);

  // A Spectator on a phone, to follow the tribute's banner at 375px.
  const phone = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
  });

  const watcher = await phone.newPage();

  if (alice === undefined) {
    throw new Error("no guest");
  }

  await alice.goto(`royalty/m/${slug}`);
  await alice.getByRole("button", { name: "Take a seat" }).click();
  await alice.getByRole("button", { name: "Deal the first Game" }).click();
  await watcher.goto(`royalty/m/${slug}`);

  await playUntilGameEnds([alice], Date.now() + 150_000);

  // The tribute takes the Table: the King asks first, on the 4×13 grid where it fits; on a
  // phone everyone follows the banner.
  for (const page of [alice, watcher]) {
    await expect(page.getByText(/^(King|Queen) tribute$/)).toBeVisible({ timeout: 15_000 });
  }

  await expect(
    alice
      .getByRole("group", { name: /^Cards (to ask for|the asker can ask for)$/ })
      .getByRole("button"),
  ).toHaveCount(52);

  await expect(
    watcher.getByText(/ \((King|Queen)\) asks? .+ for a card — \d of \d received$/),
  ).toBeVisible();
  await expect(
    watcher.getByRole("group", { name: /^Cards (to ask for|the asker can ask for)$/ }),
  ).toBeHidden();

  await expectNoHorizontalOverflow(watcher, "Royalty Room tribute");
  await expectNoSeriousA11yViolations(watcher, "Royalty Room tribute");

  // Every ask is shown to the watcher as a hit or a miss.
  await expect(watcher.getByText(/^(Hit|Miss): /)).toBeVisible({ timeout: 15_000 });

  await playTributeUntilDealt(alice, Date.now() + 60_000);

  await expect(alice.getByRole("listbox", { name: /^Your hand/ }).getByRole("option")).toHaveCount(
    13,
  );
  await expect(alice.getByText("Game 2", { exact: true })).toBeVisible();
});

test("a seated guest gets no chat while guest Room chat is off", async ({ browser }) => {
  test.skip(GUEST_ROOM_CHAT, "guest Room chat is on (GUEST_ROOM_CHAT)");

  const slug = newRoomSlug();
  const [alice] = await guests(browser, 1);

  if (alice === undefined) {
    throw new Error("no guest");
  }

  await alice.goto(`royalty/m/${slug}`);
  await alice.getByRole("button", { name: "Take a seat" }).click();
  await expect(alice.getByText(/^You're in the (North|East|South|West) Seat\./)).toBeVisible();

  await expect(alice.getByRole("region", { name: "Room chat" })).toHaveCount(0);
});
