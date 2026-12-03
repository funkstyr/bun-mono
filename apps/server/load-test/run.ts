// Load generator for tic-tac-toe or Royalty Rooms: `bun load --help` (from the repo root).
import { seededRng } from "./choices";
import { signUp } from "./http";
import { parseOptions } from "./options";
import { runRoyaltyTable } from "./royalty-table";
import { pickHumans } from "./royalty-view";
import { bump, failures, formatProgress, formatReport, newStats } from "./stats";
import { runTable } from "./table";
import type { Run } from "./table";

const PROGRESS_EVERY_MS = 5000;

const DASHBOARDS = {
  tictactoe: "http://localhost:3002/d/projects-tictactoe/tic-tac-toe",
  royalty: "http://localhost:3002/d/projects-royalty/royalty",
} as const;

const parsed = parseOptions(Bun.argv.slice(2), Date.now() % 1_000_000);

if (!parsed.ok) {
  console.error(parsed.message);
  process.exit(1);
}

const { options } = parsed;
const runId = Date.now().toString(36);
const startedAt = Date.now();

const run: Run = {
  options,
  stats: newStats(startedAt),
  rng: seededRng(options.seed),
  deadline: { at: startedAt + options.durationMs },
};

// First Ctrl-C lets every table finish its current move and report; a second quits.
process.on("SIGINT", () => {
  if (run.deadline.at > Date.now()) {
    console.log("\nStopping after current moves… (Ctrl-C again to quit now)");
    run.deadline.at = Date.now();
  } else {
    process.exit(130);
  }
});

console.log(
  `${options.tables} ${options.kind} tables against ${options.url} for ${options.durationMs / 1000}s (seed ${options.seed})`,
);

async function startTable(index: number): Promise<void> {
  await Bun.sleep((options.rampMs * index) / options.tables);

  const count = options.kind === "royalty" ? pickHumans(run.rng, options.humans) : 2;

  const players = await Promise.all(
    Array.from({ length: count }, (_, n) =>
      signUp(options.url, options.origin, `load-${runId}-${index}-${n}`),
    ),
  );

  run.stats.playersSignedUp += count;

  if (options.kind === "royalty") {
    await runRoyaltyTable(run, players);
  } else {
    const [a, b] = players;

    if (a === undefined || b === undefined) {
      throw new Error("a tic-tac-toe table needs two players");
    }

    await runTable(run, [a, b]);
  }
}

const progress = setInterval(() => {
  console.log(formatProgress(run.stats, Date.now(), options.kind));
}, PROGRESS_EVERY_MS);

const results = await Promise.allSettled(
  Array.from({ length: options.tables }, (_, i) => startTable(i)),
);

clearInterval(progress);

for (const result of results) {
  if (result.status === "rejected") {
    const reason = result.reason instanceof Error ? result.reason.message : String(result.reason);

    bump(run.stats.errors, reason);
  }
}

const endedAt = Date.now();

console.log(`\n${formatReport(run.stats, endedAt, options.kind)}`);

console.log(
  `\nGrafana (allow ~30s for the last export): ${DASHBOARDS[options.kind]}?from=${startedAt}&to=${endedAt + 60_000}`,
);

process.exit(failures(run.stats) > 0 ? 1 : 0);
