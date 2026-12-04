import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { NumberInput } from "./number-input";

afterEach(cleanup);

test("the step buttons are named by their step and change the value by it", () => {
  const onValueChange = vi.fn<(value: number | null) => void>();

  render(
    <NumberInput
      aria-label="Rest Seconds"
      value={10}
      step={5}
      min={0}
      max={59}
      onValueChange={onValueChange}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Increase by 5" }));

  expect(onValueChange).toHaveBeenLastCalledWith(15, expect.anything());

  fireEvent.click(screen.getByRole("button", { name: "Decrease by 5" }));

  expect(onValueChange).toHaveBeenLastCalledWith(5, expect.anything());
});

test("the decrease button is unavailable at the minimum", () => {
  render(<NumberInput aria-label="Rounds" value={1} min={1} max={99} />);

  const decrease = screen.getByRole("button", { name: "Decrease by 1" });

  expect(
    decrease.hasAttribute("disabled") || decrease.getAttribute("aria-disabled") === "true",
  ).toBe(true);
});
