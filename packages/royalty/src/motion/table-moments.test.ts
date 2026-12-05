import { describe, expect, it } from "vitest";

import { dealGame } from "../engine";
import { soloMoment } from "./table-moments";

describe("soloMoment", () => {
  it("is in play from the deal, on an empty Table", () => {
    expect(soloMoment(dealGame(1, 0))).toEqual({ inPlay: true, top: null, lastPlayer: null });
  });

  it("is not in play without a Game", () => {
    expect(soloMoment(null).inPlay).toBe(false);
  });
});
