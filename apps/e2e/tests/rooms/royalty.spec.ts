import { expect, test } from "@playwright/test";

import { guests, newRoomSlug, playUntilGameEnds } from "./guests";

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

  await looking.getByRole("button", { name: "Hide full tables" }).click();

  await expect(row).toHaveCount(0);
});
