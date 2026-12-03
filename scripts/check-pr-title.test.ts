import { describe, expect, test } from "bun:test";

import { isConventionalTitle } from "./check-pr-title";

describe("isConventionalTitle", () => {
  test.each([
    "feat: Open games list",
    "feat(rooms): a gone signed-in Player's Seat is freed after a 30s grace (#103)",
    "fix(rooms-worker): reject a stale join",
    "chore: fast pre-push check for affected packages",
    "refactor(royalty)!: drop the legacy save format",
    "ci: audit dependencies",
    "test(rooms-worker): Durable Object tests in the Workers runtime",
  ])("accepts %p", (title) => {
    expect(isConventionalTitle(title)).toBe(true);
  });

  test.each([
    "Add Open games list",
    "feature: Open games list",
    "Feat: Open games list",
    "feat:Open games list",
    "feat: ",
    "feat(): empty scope",
    "feat(Rooms): uppercase scope",
    "feat(rooms) : space before colon",
    "",
  ])("rejects %p", (title) => {
    expect(isConventionalTitle(title)).toBe(false);
  });
});
