import { parseArgs } from "node:util";

// What one load run does. Rates are probabilities in [0, 1].
export type LoadOptions = {
  url: string;
  origin: string;
  tables: number;
  durationMs: number;
  rampMs: number;
  thinkMs: number;
  rematch: number;
  abandon: number;
  illegal: number;
  spectate: number;
  seed: number;
};

export type ParsedOptions = { ok: true; options: LoadOptions } | { ok: false; message: string };

const USAGE = `Usage: bun load [options]

Simulated tic-tac-toe players against a running server (default localhost:3000).
Each table is two signed-up players who open a Room and play until --duration ends.

  --url <url>          Server base URL                     (http://localhost:3000)
  --origin <url>       Origin header for sign-up           (http://localhost:3001)
  --tables <n>         Concurrent tables (2 players each)  (10)
  --duration <s>       How long to run, in seconds         (60)
  --ramp <s>           Spread table starts over this long  (5)
  --think <ms>         Average pause before each move      (250)
  --rematch <p>        Chance of a rematch after a game    (0.5)
  --abandon <p>        Chance a game is walked away from   (0.1)
  --illegal <p>        Chance of a bad move before a move  (0.05)
  --spectate <p>       Chance a Room gets a spectator      (0.2)
  --seed <n>           Random seed, for repeatable runs    (time)
  --allow-remote       Permit a non-localhost --url (it creates real users)
  --help`;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function parseOptions(argv: Array<string>, defaultSeed: number): ParsedOptions {
  let values;

  try {
    ({ values } = parseArgs({
      args: argv,
      strict: true,
      options: {
        url: { type: "string", default: "http://localhost:3000" },
        origin: { type: "string", default: "http://localhost:3001" },
        tables: { type: "string", default: "10" },
        duration: { type: "string", default: "60" },
        ramp: { type: "string", default: "5" },
        think: { type: "string", default: "250" },
        rematch: { type: "string", default: "0.5" },
        abandon: { type: "string", default: "0.1" },
        illegal: { type: "string", default: "0.05" },
        spectate: { type: "string", default: "0.2" },
        seed: { type: "string" },
        "allow-remote": { type: "boolean", default: false },
        help: { type: "boolean", default: false },
      },
    }));
  } catch (error) {
    return { ok: false, message: `${String(error)}\n\n${USAGE}` };
  }

  if (values.help) {
    return { ok: false, message: USAGE };
  }

  const problems: Array<string> = [];

  const count = (name: string, raw: string, min: number): number => {
    const n = Number(raw);

    if (!Number.isInteger(n) || n < min) {
      problems.push(`--${name} must be a whole number ≥ ${min} (got ${raw})`);
    }

    return n;
  };

  const rate = (name: string, raw: string): number => {
    const n = Number(raw);

    if (!(n >= 0 && n <= 1)) {
      problems.push(`--${name} must be between 0 and 1 (got ${raw})`);
    }

    return n;
  };

  const options: LoadOptions = {
    url: values.url.replace(/\/+$/, ""),
    origin: values.origin,
    tables: count("tables", values.tables, 1),
    durationMs: count("duration", values.duration, 1) * 1000,
    rampMs: count("ramp", values.ramp, 0) * 1000,
    thinkMs: count("think", values.think, 0),
    rematch: rate("rematch", values.rematch),
    abandon: rate("abandon", values.abandon),
    illegal: rate("illegal", values.illegal),
    spectate: rate("spectate", values.spectate),
    seed: values.seed === undefined ? defaultSeed : count("seed", values.seed, 0),
  };

  const host = URL.canParse(options.url) ? new URL(options.url).hostname : null;

  if (host === null) {
    problems.push(`--url is not a URL (got ${options.url})`);
  } else if (!LOCAL_HOSTS.has(host) && !values["allow-remote"]) {
    problems.push(`--url ${options.url} is not local; pass --allow-remote if you mean it`);
  }

  if (problems.length > 0) {
    return { ok: false, message: `${problems.join("\n")}\n\n${USAGE}` };
  }

  return { ok: true, options };
}
