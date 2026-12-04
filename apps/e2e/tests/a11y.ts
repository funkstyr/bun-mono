import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

type Impact = "minor" | "moderate" | "serious" | "critical";

// One known violation left in place on purpose: the rule, the element it fires
// on, and the follow-up issue that tracks fixing it.
type A11yExclusion = {
  rule: string;
  selector: string;
  reason: string;
};

type ScanOptions = {
  exclude?: ReadonlyArray<A11yExclusion>;
};

const BLOCKING: ReadonlySet<Impact> = new Set(["serious", "critical"]);

// Dialogs and sheets fade in; scanning mid-transition reads half-transparent
// text as low contrast. Wait for every finite animation to settle first.
export async function settleAnimations(page: Page) {
  await page.evaluate(async () => {
    const finite = document
      .getAnimations()
      .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity);

    await Promise.all(finite.map((a) => a.finished.catch(() => undefined)));
  });
}

function isExcluded(rule: string, target: string, exclude: ReadonlyArray<A11yExclusion>) {
  return exclude.some((e) => e.rule === rule && e.selector === target);
}

// Runs axe on the current page and fails on any serious or critical violation,
// listing each as `rule (impact): target` so the failure reads without a trace.
// `context` names the screen in the failure message.
export async function expectNoSeriousA11yViolations(
  page: Page,
  context: string,
  options: ScanOptions = {},
) {
  const exclude = options.exclude ?? [];

  await settleAnimations(page);

  const { violations } = await new AxeBuilder({ page }).analyze();

  const lines = violations
    .filter((v) => v.impact !== undefined && v.impact !== null && BLOCKING.has(v.impact))
    .flatMap((v) =>
      v.nodes
        .map((n) => ({ target: n.target.join(" "), detail: n.any[0]?.message ?? v.help }))
        .filter(({ target }) => !isExcluded(v.id, target, exclude))
        .map(({ target, detail }) => `${v.id} (${v.impact}): ${target} — ${detail}`),
    );

  expect(lines, `serious/critical a11y violations on ${context}`).toEqual([]);
}
