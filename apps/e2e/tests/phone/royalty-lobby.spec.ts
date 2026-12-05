import { expect, test } from "@playwright/test";

import { e2ePorts } from "../../ports";
import { expectNoSeriousA11yViolations } from "../a11y";
import { expectNoHorizontalOverflow, expectTapTargets, testInEachTheme } from "./layout";

// The Lobby needs the rooms-worker, so this phone spec runs against the static
// build pointed at it (the `rooms` site) rather than the plain one.
test.use({ baseURL: `http://localhost:${e2ePorts.roomsSite}/projects/` });

testInEachTheme("the Royalty Lobby leads with Quick match on a phone", async (page) => {
  await page.goto("royalty/m");

  const main = page.getByRole("main");
  const quickMatch = main.getByRole("button", { name: "Quick match" });
  const openPrivate = main.getByRole("button", { name: "Open a private Room" });

  // One Quick match, and the first action on screen.
  await expect(quickMatch).toHaveCount(1);
  await expect(quickMatch).toBeInViewport();
  await expect(openPrivate).toBeInViewport();
  await expect(main.getByRole("radiogroup", { name: "Room visibility" })).toBeHidden();

  const [first, second] = await Promise.all([quickMatch.boundingBox(), openPrivate.boundingBox()]);

  expect(first?.y).toBeLessThan(second?.y ?? 0);

  await expect(main.getByRole("heading", { name: "Open games" })).toBeVisible();
  await expectNoHorizontalOverflow(page, "Royalty Lobby");
  await expectTapTargets(main, "Royalty Lobby");
  await expectNoSeriousA11yViolations(page, "Royalty Lobby");

  await main.getByRole("button", { name: "Room options" }).click();
  await main.getByRole("radio", { name: "Public" }).click();

  await expect(main.getByRole("button", { name: "Open a public Room" })).toBeVisible();
  await expectNoHorizontalOverflow(page, "Royalty Lobby, Room options open");
  await expectTapTargets(main, "Royalty Lobby, Room options open");
  await expectNoSeriousA11yViolations(page, "Royalty Lobby, Room options open");
});
