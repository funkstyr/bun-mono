import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { RoomWaitNotice } from "./room-wait-notice";

afterEach(cleanup);

describe("RoomWaitNotice", () => {
  it("shows the game's waiting line while the socket connects or reconnects", () => {
    const { rerender } = render(
      <RoomWaitNotice connection="connecting" waiting="Connecting to the board…" />,
    );

    expect(screen.getByText("Connecting to the board…")).toBeTruthy();

    rerender(<RoomWaitNotice connection="closed" waiting="Connecting to the board…" />);

    expect(screen.getByText("Connecting to the board…")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says the game server can't be reached once the Room is unavailable", () => {
    render(<RoomWaitNotice connection="unavailable" waiting="Connecting to the board…" />);

    expect(screen.getByRole("alert").textContent).toMatch(/Can’t reach the game server/);
    expect(screen.queryByText("Connecting to the board…")).toBeNull();
  });
});
