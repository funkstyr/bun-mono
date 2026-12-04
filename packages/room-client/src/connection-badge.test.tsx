import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ConnectionBadge } from "./connection-badge";

afterEach(cleanup);

describe("ConnectionBadge", () => {
  it.each([
    ["connecting", "Connecting…"],
    ["open", "Live"],
    ["closed", "Reconnecting…"],
    ["unavailable", "Unavailable"],
  ] as const)("reads %s as %s", (connection, label) => {
    render(<ConnectionBadge connection={connection} />);

    expect(screen.getByRole("status").textContent).toBe(label);
  });
});
