import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { Seat } from "../engine";
import { useVibrationCues } from "./use-vibration-cues";
import { VIBRATION_PATTERNS } from "./vibrate";
import type { Vibrate } from "./vibrate";
import type { TurnMoment } from "./vibration-cue";

type Props = { moment: TurnMoment; enabled: boolean; viewer: Seat | null };

const playing = (turn: Seat): TurnMoment => ({ phase: "playing", turn });

const OVER: TurnMoment = { phase: "over", turn: null };

function setup(initial: Props) {
  const vibrate = vi.fn<Vibrate>(() => true);

  const view = renderHook(
    ({ moment, enabled, viewer }: Props) => useVibrationCues(moment, viewer, enabled, vibrate),
    { initialProps: initial },
  );

  return { vibrate, rerender: view.rerender };
}

describe("useVibrationCues", () => {
  it("with Vibrate on, buzzes on your turn and at the end of a Game", () => {
    const { vibrate, rerender } = setup({ moment: playing(1), enabled: true, viewer: 2 });

    rerender({ moment: playing(2), enabled: true, viewer: 2 });
    rerender({ moment: playing(3), enabled: true, viewer: 2 });
    rerender({ moment: OVER, enabled: true, viewer: 2 });

    expect(vibrate.mock.calls).toEqual([
      [VIBRATION_PATTERNS["your-turn"]],
      [VIBRATION_PATTERNS["game-end"]],
    ]);
  });

  it("with Vibrate off, never buzzes", () => {
    const { vibrate, rerender } = setup({ moment: playing(1), enabled: false, viewer: 2 });

    rerender({ moment: playing(2), enabled: false, viewer: 2 });
    rerender({ moment: OVER, enabled: false, viewer: 2 });

    expect(vibrate).not.toHaveBeenCalled();
  });

  it("doesn't buzz on the first draw (a reload mid-turn) or a re-render", () => {
    const { vibrate, rerender } = setup({ moment: playing(2), enabled: true, viewer: 2 });

    rerender({ moment: playing(2), enabled: true, viewer: 2 });

    expect(vibrate).not.toHaveBeenCalled();
  });

  it("turning Vibrate on mid-turn doesn't buzz for the turn already under way", () => {
    const { vibrate, rerender } = setup({ moment: playing(1), enabled: false, viewer: 2 });

    rerender({ moment: playing(2), enabled: false, viewer: 2 });
    rerender({ moment: playing(2), enabled: true, viewer: 2 });

    expect(vibrate).not.toHaveBeenCalled();
  });

  it("never buzzes a Spectator", () => {
    const { vibrate, rerender } = setup({ moment: playing(1), enabled: true, viewer: null });

    rerender({ moment: playing(2), enabled: true, viewer: null });
    rerender({ moment: OVER, enabled: true, viewer: null });

    expect(vibrate).not.toHaveBeenCalled();
  });
});
