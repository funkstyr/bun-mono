import { useEffect, useRef } from "react";

import type { Seat } from "../engine";
import { buzz, deviceVibrate } from "./vibrate";
import type { Vibrate } from "./vibrate";
import { vibrationCue } from "./vibration-cue";
import type { TurnMoment } from "./vibration-cue";

// Buzzes the phone when it becomes your turn and when a Game ends, while `enabled` (the
// Vibrate setting). Follows the game state, not the drawn Table, so a staged play motion
// doesn't delay it. `vibrate` defaults to the browser's (none on iOS and desktop Safari).
export function useVibrationCues(
  moment: TurnMoment,
  viewerSeat: Seat | null,
  enabled: boolean,
  vibrate?: Vibrate,
): void {
  const prev = useRef(moment);

  const { phase, turn } = moment;

  useEffect(() => {
    const before = prev.current;
    const now: TurnMoment = { phase, turn };

    prev.current = now;

    const cue = enabled ? vibrationCue(before, now, viewerSeat) : null;

    if (cue !== null) {
      buzz(cue, vibrate ?? deviceVibrate());
    }
  }, [phase, turn, viewerSeat, enabled, vibrate]);
}
