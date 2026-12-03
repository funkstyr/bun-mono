import { useEffect } from "react";

// Runs `action` once, `delayMs` after it was armed; `null` arms nothing. A new
// `action` (or delay) re-arms with the full delay and drops the pending one, so
// memoize the action on the state it was computed for (a bot's move for this
// board): it then never lands on a state it wasn't decided for.
export function useDelayedAction(delayMs: number | null, action: () => void): void {
  useEffect(() => {
    if (delayMs === null) {
      return undefined;
    }

    const timer = setTimeout(action, delayMs);

    return () => clearTimeout(timer);
  }, [delayMs, action]);
}
