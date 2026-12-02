import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import { ThemeProvider } from "@bun-mono/core-ui/theme-provider";
import { createAgent } from "@bun-mono/core-ui/ui-agent";

import { ThemeSection } from "./theme-section";

const agent = createAgent();

afterEach(cleanup);

function renderSection() {
  render(
    <ThemeProvider>
      <ThemeSection />
    </ThemeProvider>,
  );
}

test("an agent finds the theme picker by name", () => {
  renderSection();

  const components = agent.snapshot().filter((entry) => !entry.offPage);

  expect(components.filter((entry) => !entry.label).map((entry) => entry.ref)).toEqual([]);

  expect(components.map((entry) => entry.label)).toContain("Theme");
});

test("an agent switching the theme to Dark updates the trigger", async () => {
  renderSection();

  const result = await agent.act({
    steps: [{ ref: "Theme", action: "setValue", args: ["Dark"] }],
  });

  expect(result.error?.message).toBeUndefined();
  expect(result.ok).toBe(true);
  expect(await screen.findByText("Dark", { selector: "[data-slot='select-value']" })).toBeTruthy();
});
