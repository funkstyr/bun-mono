import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import { ThemeProvider } from "@projects/core-ui/theme-provider";
import { ThemeToggle } from "@projects/core-ui/theme-toggle";
import { toast } from "@projects/core-ui/toast";
import { Toaster } from "@projects/core-ui/toaster";
import { createAgent } from "@projects/core-ui/ui-agent";

const agent = createAgent();

afterEach(() => {
  act(() => {
    toast.dismiss();
  });

  cleanup();
});

function renderChrome() {
  render(
    <ThemeProvider>
      <ThemeToggle />

      <Toaster />
    </ThemeProvider>,
  );
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
  });
}

function toastEntries() {
  return agent.snapshot().filter((entry) => entry.component === "toast" && !entry.offPage);
}

test("an agent turns on dark mode from the header toggle", async () => {
  renderChrome();

  const result = await agent.act({
    steps: [{ ref: "Dark mode", action: "setPressed", args: [true] }],
  });

  expect(result.error?.message).toBeUndefined();
  expect(screen.getByRole("button", { name: "Dark mode" }).getAttribute("aria-pressed")).toBe(
    "true",
  );
});

test("an agent reads the outcome of its action from a toast", async () => {
  renderChrome();

  act(() => {
    toast.success("Profile updated");
  });

  await settle();

  expect(toastEntries().map((entry) => entry.label)).toEqual(["Profile updated"]);
});

test("an agent presses a toast's action", async () => {
  renderChrome();

  let retried = 0;

  act(() => {
    toast.error("Error: request failed", {
      action: {
        label: "retry",
        onAction: () => {
          retried++;
        },
      },
    });
  });

  await settle();

  const result = await agent.act({
    steps: [{ ref: "Error: request failed", action: "press", args: ["retry"] }],
  });

  expect(result.error?.message).toBeUndefined();
  expect(retried).toBe(1);
});
