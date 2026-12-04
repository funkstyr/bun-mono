import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { AiEmptyState } from "./ai-empty-state";

afterEach(cleanup);

test("picking a suggestion sends its prompt", () => {
  const onPick = vi.fn<(prompt: string) => void>();

  render(<AiEmptyState onPick={onPick} />);

  fireEvent.click(screen.getByRole("button", { name: "Plan a 20-minute interval workout" }));

  expect(onPick).toHaveBeenCalledWith("Plan a 20-minute interval workout");
});
