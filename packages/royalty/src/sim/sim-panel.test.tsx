import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import { SimPanel } from "./sim-panel";

afterEach(cleanup);

test("labels each Seat's strategy by its Seat name", () => {
  render(<SimPanel />);

  for (const name of ["North", "East", "South", "West"]) {
    expect(screen.getByText(`${name} strategy`)).toBeTruthy();
  }
});

test("names the Seats in the results of a run", () => {
  render(<SimPanel />);

  fireEvent.change(screen.getByRole("textbox", { name: "Seed (blank = random)" }), {
    target: { value: "7" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Run" }));

  for (const name of ["North", "East", "South", "West"]) {
    expect(screen.getByRole("cell", { name })).toBeTruthy();
  }
});
