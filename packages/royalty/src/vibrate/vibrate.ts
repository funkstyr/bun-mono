import type { VibrationCue } from "./vibration-cue";

// `navigator.vibrate`'s shape: injected in tests, the browser's own in the app.
export type Vibrate = (pattern: VibratePattern) => boolean;

// Short and distinct: one tap for your turn, two for the end of a Game.
export const VIBRATION_PATTERNS: Readonly<Record<VibrationCue, VibratePattern>> = {
  "your-turn": 40,
  "game-end": [60, 80, 60],
};

// Buzzes the cue's pattern. A browser may refuse or throw (a blocked frame): vibration is a
// nicety, so that never reaches the Game.
export function buzz(cue: VibrationCue, vibrate: Vibrate | null): void {
  if (vibrate === null) {
    return;
  }

  try {
    vibrate(VIBRATION_PATTERNS[cue]);
  } catch {
    // Nothing to do: the phone just doesn't buzz.
  }
}

// The page's navigator, or null outside a browser (server rendering, tests in node).
function browserNavigator(): Navigator | null {
  return "navigator" in globalThis ? globalThis.navigator : null;
}

// Whether this browser can vibrate at all: Android browsers can; iOS and desktop Safari have no
// `navigator.vibrate`.
export function canVibrate(): boolean {
  const nav = browserNavigator();

  return nav !== null && "vibrate" in nav;
}

// The browser's vibrate, or null where there is none. Browsers ignore (and warn about) a call
// before the page's first tap, so until then it does nothing.
export function deviceVibrate(): Vibrate | null {
  const nav = browserNavigator();

  if (nav === null || !("vibrate" in nav)) {
    return null;
  }

  return (pattern) => {
    if ("userActivation" in nav && !nav.userActivation.hasBeenActive) {
      return false;
    }

    return nav.vibrate(pattern);
  };
}
