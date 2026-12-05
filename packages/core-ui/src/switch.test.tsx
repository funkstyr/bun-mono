import { useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import { Switch } from "./switch";
import { createAgent } from "./ui-agent";

afterEach(cleanup);

function Setting() {
  const [on, setOn] = useState(false);

  return (
    <label>
      Hide full tables
      <Switch checked={on} onCheckedChange={setOn} />
    </label>
  );
}

test("turns on and off from a press, named by its label", () => {
  render(<Setting />);

  const toggle = screen.getByRole("switch", { name: "Hide full tables" });

  expect(toggle.getAttribute("aria-checked")).toBe("false");
  expect(toggle.dataset.size).toBe("default");

  fireEvent.click(toggle);

  expect(toggle.getAttribute("aria-checked")).toBe("true");

  fireEvent.click(screen.getByText("Hide full tables"));

  expect(toggle.getAttribute("aria-checked")).toBe("false");
});

test("takes a compact size and extra classes", () => {
  render(
    <label>
      Mute
      <Switch size="sm" className="ms-2" />
    </label>,
  );

  const toggle = screen.getByRole("switch", { name: "Mute" });

  expect(toggle.dataset.size).toBe("sm");
  expect(toggle.className).toContain("ms-2");
});

test("an agent sees the switch and turns it on", async () => {
  render(<Setting />);

  const agent = createAgent();

  const entry = agent.snapshot().find((item) => item.label === "Hide full tables");

  expect(entry?.component).toBe("switch");

  const result = await act(() =>
    agent.act({ steps: [{ ref: "Hide full tables", action: "toggle" }] }),
  );

  expect(result.error?.message).toBeUndefined();
  expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("true");
});
