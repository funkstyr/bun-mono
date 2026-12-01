// PROTOTYPE — throwaway TUI shell. Drive the TanStack DB collections by hand and
// watch the live state change. Run with: bun run prototype-tanstack-db/cli.ts
// (or `bun --filter @bun-mono/workout-timer proto:db` from the repo root).
//
// This shell is NOT meant to ship. Only collections.ts is potentially keepable.

import {
  addSet,
  addSlot,
  addWorkout,
  clearAll,
  deleteSet,
  preloadAll,
  renameSet,
  resolveWorkouts,
  setsByName,
  setsCollection,
  workoutsCollection,
} from "./collections.ts";
import { STORE_FILE_PATH } from "./storage-shim.ts";

const BOLD = "\x1b[1m";
const DIM = "\x1b[2m";
const RESET = "\x1b[0m";
const CYAN = "\x1b[36m";

function latestSetId(): string | undefined {
  const sorted = [...setsCollection.toArray].sort((a, b) => a.createdAt - b.createdAt);
  return sorted.at(-1)?.id;
}

function latestWorkoutId(): string | undefined {
  const sorted = [...workoutsCollection.toArray].sort((a, b) => a.createdAt - b.createdAt);
  return sorted.at(-1)?.id;
}

function render(): void {
  console.clear();
  const lines: string[] = [];

  lines.push(`${BOLD}${CYAN}TanStack DB · workout-timer persistence prototype${RESET}`);
  lines.push(`${DIM}persisted to ${STORE_FILE_PATH} — survives restart${RESET}`);
  lines.push("");

  // --- Sets (via the live query, ordered by name) ---
  const sets = setsByName.toArray;
  lines.push(`${BOLD}Sets${RESET} ${DIM}(live query: setsByName, ordered)${RESET}`);
  if (sets.length === 0) {
    lines.push(`  ${DIM}none yet — press [s]${RESET}`);
  } else {
    for (const s of sets) {
      const c = s.config;
      lines.push(
        `  • ${BOLD}${s.name}${RESET} ${DIM}${c.rounds}×${c.activeSec}s / rest ${c.restSec}s${RESET}`,
      );
    }
  }
  lines.push("");

  // --- Workouts (resolved against the sets collection in JS) ---
  const workouts = resolveWorkouts();
  lines.push(`${BOLD}Workouts${RESET} ${DIM}(resolved: slots → set names)${RESET}`);
  if (workouts.length === 0) {
    lines.push(`  ${DIM}none yet — press [w]${RESET}`);
  } else {
    for (const { workout, setNames, totalActiveSec } of workouts) {
      const slots = setNames.length > 0 ? setNames.join(" → ") : `${DIM}empty${RESET}`;
      lines.push(
        `  • ${BOLD}${workout.name}${RESET} ${DIM}×${workout.repeats}${RESET}  [${slots}]  ${DIM}${totalActiveSec}s active${RESET}`,
      );
    }
  }
  lines.push("");

  lines.push(
    `${DIM}storage: ${setsCollection.utils.getStorageSize()} + ${workoutsCollection.utils.getStorageSize()} bytes${RESET}`,
  );
  lines.push("");
  lines.push(
    [
      `${BOLD}[s]${RESET}${DIM} add set${RESET}`,
      `${BOLD}[w]${RESET}${DIM} add workout${RESET}`,
      `${BOLD}[a]${RESET}${DIM} latest set → latest workout${RESET}`,
      `${BOLD}[r]${RESET}${DIM} rename latest set${RESET}`,
      `${BOLD}[d]${RESET}${DIM} delete latest set${RESET}`,
      `${BOLD}[x]${RESET}${DIM} clear all${RESET}`,
      `${BOLD}[q]${RESET}${DIM} quit${RESET}`,
    ].join("  "),
  );

  process.stdout.write(`${lines.join("\n")}\n`);
}

function handleKey(key: string): void {
  switch (key) {
    case "s":
      addSet(`Set ${setsCollection.toArray.length + 1}`);
      break;
    case "w":
      addWorkout(`Workout ${workoutsCollection.toArray.length + 1}`);
      break;
    case "a": {
      const setId = latestSetId();
      const workoutId = latestWorkoutId();
      if (setId && workoutId) addSlot(workoutId, setId);
      break;
    }
    case "r": {
      const id = latestSetId();
      if (id) renameSet(id, `Renamed ${Math.floor(Date.now() / 1000) % 10000}`);
      break;
    }
    case "d": {
      const id = latestSetId();
      if (id) deleteSet(id);
      break;
    }
    case "x":
      clearAll();
      break;
    default:
      break;
  }
}

async function main(): Promise<void> {
  await preloadAll();

  // Re-render whenever the live state changes — this is the "live" in live query.
  let queued = false;
  const scheduleRender = (): void => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      render();
    });
  };
  setsByName.subscribeChanges(scheduleRender);
  workoutsCollection.subscribeChanges(scheduleRender);

  render();

  const stdin = process.stdin;
  stdin.setRawMode?.(true);
  stdin.resume();
  stdin.setEncoding("utf8");
  stdin.on("data", (data: string) => {
    const key = data.toString();
    if (key === "q" || key === "" /* ctrl-c */) {
      stdin.setRawMode?.(false);
      console.clear();
      process.exit(0);
    }
    handleKey(key);
    render();
  });
}

void main();
