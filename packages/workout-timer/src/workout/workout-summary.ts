import { formatMmSs } from "../format";

type WorkoutSummaryInput = { setCount: number; repeats: number; durationMs: number };

function count(n: number, noun: string, plural: string): string {
  return `${n} ${n === 1 ? noun : plural}`;
}

// One line describing a saved workout in the library: "3 sets · 2 passes · ~12:34".
export function workoutSummary({ setCount, repeats, durationMs }: WorkoutSummaryInput): string {
  const length = formatMmSs(Math.round(durationMs / 1000));

  return `${count(setCount, "set", "sets")} · ${count(repeats, "pass", "passes")} · ~${length}`;
}
