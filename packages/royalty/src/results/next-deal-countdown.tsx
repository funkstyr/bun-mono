import { useEffect, useState } from "react";
import type { JSX } from "react";

import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
} from "@projects/core-ui/progress";

import { countdownPercent } from "./results";

const TICK_MS = 100;

// A bar that fills over the Room's wait for the next deal, from when it appeared. A
// Progress, so an agent and a screen reader get "Next Game starting…" and how far along.
export function NextDealCountdown({ totalMs }: { totalMs: number }): JSX.Element {
  const [startedAt] = useState(() => performance.now());

  const [now, setNow] = useState(startedAt);

  useEffect(() => {
    const timer = setInterval(() => {
      const at = performance.now();

      setNow(at);

      if (at - startedAt >= totalMs) {
        clearInterval(timer);
      }
    }, TICK_MS);

    return () => clearInterval(timer);
  }, [startedAt, totalMs]);

  const percent = countdownPercent(startedAt, now, totalMs);

  return (
    <Progress value={percent}>
      <ProgressLabel className="text-muted-foreground font-normal">
        Next Game starting…
      </ProgressLabel>

      <ProgressTrack className="h-1.5 rounded-full">
        <ProgressIndicator className="rounded-full" />
      </ProgressTrack>
    </Progress>
  );
}
