import type { JSX } from "react";

import { GameToggle } from "@projects/core-ui/game-header";
import { useMediaQuery } from "@projects/core-ui/use-media-query";

import { canVibrate } from "./vibrate";
import { useVibratePref } from "./vibrate-pref";

// The Vibrate setting in the Game actions: buzz on your turn and at the end of a Game. Only on
// a touch device whose browser can vibrate (Android), so iOS and desktop get no dead control.
// The media query is false on the server and while hydrating, so the markup agrees.
export function VibrateSetting(): JSX.Element | null {
  const touch = useMediaQuery("(pointer: coarse)");

  const { vibrate, setVibrate } = useVibratePref();

  if (!touch || !canVibrate()) {
    return null;
  }

  return (
    <GameToggle checked={vibrate} onCheckedChange={setVibrate}>
      Vibrate
    </GameToggle>
  );
}
