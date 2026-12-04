import { cleanup, render, screen } from "@testing-library/react";
import type { UIMessage } from "ai";
import { afterEach, expect, test } from "vitest";

import { AiMessage } from "./ai-message";

afterEach(cleanup);

const message = (role: UIMessage["role"], text: string): UIMessage => ({
  id: `${role}-1`,
  role,
  parts: [{ type: "text", text }],
});

test("labels a turn by who said it and shows its text", () => {
  render(<AiMessage message={message("user", "Plan a workout")} streaming={false} />);

  expect(screen.getByRole("article", { name: "You" }).textContent).toContain("Plan a workout");
});

test("renders the assistant's markdown as text, without the markup", () => {
  render(<AiMessage message={message("assistant", "**Warm up** first")} streaming={false} />);

  const turn = screen.getByRole("article", { name: "Assistant" });

  expect(turn.textContent).toContain("Warm up first");
  expect(turn.textContent).not.toContain("**");
});
