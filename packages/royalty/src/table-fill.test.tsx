import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import { TableFill } from "./table-fill";

afterEach(cleanup);

test("shades one seat icon per human Player and names the fill for screen readers", () => {
  const { container } = render(<TableFill humanSeats={3} queued={0} />);

  expect(screen.getByText("3 of 4 Seats taken")).toBeTruthy();
  expect(container.querySelectorAll("[data-seat='taken']")).toHaveLength(3);
  expect(container.querySelectorAll("[data-seat='open']")).toHaveLength(1);
  expect(screen.queryByText(/waiting/)).toBeNull();
});

test("says how many are queued behind a full table", () => {
  render(<TableFill humanSeats={4} queued={2} />);

  expect(screen.getByText("4 of 4 Seats taken")).toBeTruthy();
  expect(screen.getByText("2 waiting")).toBeTruthy();
});
