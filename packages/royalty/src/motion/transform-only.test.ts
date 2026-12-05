import { describe, expect, it } from "vitest";

import { transformKeyframes } from "./transform-only";

const frame = (transform: string, width: string, height: string): ComputedKeyframe => ({
  composite: "auto",
  computedOffset: 0,
  easing: "linear",
  offset: null,
  transform,
  width,
  height,
});

describe("transformKeyframes", () => {
  it("moves from the old place scaled to the old size, to the new place", () => {
    const keyframes = transformKeyframes([
      frame("matrix(1, 0, 0, 1, 10, 600)", "44px", "48px"),
      frame("matrix(1, 0, 0, 1, 120, 300)", "88px", "72px"),
    ]);

    expect(keyframes).toEqual([
      { transform: "matrix(1, 0, 0, 1, 10, 600) scale(0.5, 0.6666666666666666)" },
      { transform: "matrix(1, 0, 0, 1, 120, 300)" },
    ]);
  });

  it("animates no width or height", () => {
    const keyframes = transformKeyframes([
      frame("none", "40px", "56px"),
      frame("none", "52px", "72px"),
    ]);

    expect(keyframes?.flatMap((k) => Object.keys(k))).toEqual(["transform", "transform"]);
  });

  it("leaves keyframes that aren't a move between two boxes alone", () => {
    expect(transformKeyframes([])).toBeNull();
    expect(
      transformKeyframes([frame("none", "auto", "48px"), frame("none", "52px", "72px")]),
    ).toBeNull();
  });
});
