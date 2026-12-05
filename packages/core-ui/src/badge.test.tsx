import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import { Badge } from "./badge";
import { createAgent } from "./ui-agent";

afterEach(cleanup);

test("a badge is plain text beside its control: read in the control's name, not a control itself", () => {
  render(
    <button type="button">
      Chat <Badge>2</Badge>
    </button>,
  );

  const badge = screen.getByText("2");

  expect(badge.tagName).toBe("SPAN");
  expect(badge.dataset["variant"]).toBe("default");
  expect(screen.getByRole("button", { name: "Chat 2" })).toBeTruthy();
  expect(createAgent().snapshot()).toEqual([]);
});
