import { describe, expect, it } from "vitest";

import { isReservedUsername } from "./reserved-usernames";

describe("isReservedUsername", () => {
  it("reserves a listed name", () => {
    expect(isReservedUsername("admin")).toBe(true);
  });

  it("reserves a listed name in any letter case", () => {
    expect(isReservedUsername("AdMiN")).toBe(true);
  });

  it("allows a name that only contains a reserved one", () => {
    expect(isReservedUsername("admin42")).toBe(false);
  });
});
