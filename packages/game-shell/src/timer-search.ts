import type { AnySchema } from "@tanstack/react-router";
import { type } from "arktype";

import type { TimerKind, TimerView } from "@projects/workout-timer/timer-app";

const timerSearchSchema = type({
  "view?": "'list' | 'edit' | 'run' | undefined",
  "kind?": "'set' | 'workout' | undefined",
  "id?": "string | undefined",
});

// `/timer`'s search: which screen, which kind of timer, which timer.
export type TimerSearch = {
  view: TimerView;
  kind: TimerKind | undefined;
  id: string | undefined;
};

// Takes the raw search TanStack Router parsed from the URL.
export function validateTimerSearch(search: AnySchema): TimerSearch {
  const parsed = timerSearchSchema(search);

  if (parsed instanceof type.errors) {
    return { view: "list", kind: undefined, id: undefined };
  }

  return { view: parsed.view ?? "list", kind: parsed.kind, id: parsed.id };
}
