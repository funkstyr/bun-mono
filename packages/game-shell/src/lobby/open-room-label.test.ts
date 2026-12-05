import { describe, expect, it } from "vitest";

import { openRoomLabel } from "./open-room-label";

describe("openRoomLabel", () => {
  it("names a private Room by default", () => {
    expect(openRoomLabel("private")).toBe("Open a private Room");
  });

  it("names a public Room once public is picked", () => {
    expect(openRoomLabel("public")).toBe("Open a public Room");
  });
});
