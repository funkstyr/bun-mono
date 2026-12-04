import { expect, it } from "vitest";

import { validateRoomSearch } from "./room-search";

it("keeps ?visibility=public, which founds the Room public", () => {
  expect(validateRoomSearch({ visibility: "public" })).toEqual({ visibility: "public" });
});

it("drops anything else, so a Room is private unless asked", () => {
  expect(validateRoomSearch({})).toEqual({});
  expect(validateRoomSearch({ visibility: "private" })).toEqual({});
  expect(validateRoomSearch({ visibility: "everyone" })).toEqual({});
});
