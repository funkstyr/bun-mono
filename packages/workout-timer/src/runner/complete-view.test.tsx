import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { CompleteView } from "./complete-view";

afterEach(cleanup);

test("shows what finished and how long it took, then repeats or returns", () => {
  const onRepeat = vi.fn<() => void>();
  const onDone = vi.fn<() => void>();

  render(<CompleteView elapsedMs={754_400} heading="Tabata" onRepeat={onRepeat} onDone={onDone} />);

  expect(screen.getByText("DONE")).toBeTruthy();
  expect(screen.getByText("Tabata")).toBeTruthy();
  expect(screen.getByText("12:34")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Repeat" }));
  fireEvent.click(screen.getByRole("button", { name: "Done" }));

  expect(onRepeat).toHaveBeenCalledOnce();
  expect(onDone).toHaveBeenCalledOnce();
});
