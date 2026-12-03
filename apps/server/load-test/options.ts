import { parseArgs } from "node:util";

export type LoadKind = "tictactoe" | "royalty";

// People per Royalty table; bots fill the other Seats. 1 ≤ min ≤ max ≤ 4.
export type HumansRange = { min: number; max: number };

// What one load run does. Rates are probabilities in [0, 1].
export type LoadOptions = {
  kind: LoadKind;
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
  humans: HumansRange;
  leave: number;
  seed: number;
};

export type ParsedOptions = { ok: true; options: LoadOptions } | { ok: false; message: string };

// The flags a profile or a kind can default; an explicit flag always wins.
type Tunable = {
  tables: string;
  duration: string;
  think: string;
  illegal: string;
  spectate: string;
  humans: string;
  leave: string;
};

const TICTACTOE_DEFAULTS: Tunable = {
  tables: "10",
  duration: "60",
  think: "250",
  illegal: "0.05",
  spectate: "0.2",
  humans: "2",
  leave: "0",
};

const ROYALTY_DEFAULTS: Tunable = {
  tables: "10",
  duration: "60",
  think: "1000",
  illegal: "0.05",
  spectate: "0.2",
  humans: "1-4",
  leave: "0.05",
};

const PROFILES = {
  // Many fast four-person tables: capacity and round-trip latency.
  stress: {
    tables: "50",
    duration: "60",
    think: "50",
    illegal: "0.02",
    spectate: "0.1",
    humans: "4",
    leave: "0.02",
  },
  // Human-paced tables with bots: believable trends for the Royalty dashboard.
  realistic: {
    tables: "10",
    duration: "300",
    think: "4000",
    illegal: "0.02",
    spectate: "0.2",
    humans: "1-3",
    leave: "0.1",
  },
} satisfies Record<string, Tunable>;

const USAGE = `Usage: bun load [options]

Simulated players against a running server (default localhost:3000).
Tic-tac-toe: each table is two signed-up players who open Room after Room.
Royalty: each table is 1-4 signed-up players in one Room; bots fill the rest.

  --kind <kind>        tictactoe or royalty                (tictactoe)
  --profile <name>     Royalty preset: stress or realistic
                         stress:    50 tables, 4 people, 50ms think, 60s
                         realistic: 10 tables, 1-3 people, 4s think, 300s
  --url <url>          Server base URL                     (http://localhost:3000)
  --origin <url>       Origin header for sign-up, sockets  (http://localhost:3001)
  --tables <n>         Concurrent tables                   (10)
  --duration <s>       How long to run, in seconds         (60)
  --ramp <s>           Spread table starts over this long  (5)
  --think <ms>         Average pause before each move      (250; royalty 1000)
  --illegal <p>        Chance of a bad move before a move  (0.05)
  --spectate <p>       Chance a Room gets a spectator      (0.2)
  --humans <n|a-b>     Royalty: people per table, 1-4      (1-4)
  --leave <p>          Royalty: chance a person leaves a Game midway (0.05)
  --rematch <p>        Tic-tac-toe: chance of a rematch    (0.5)
  --abandon <p>        Tic-tac-toe: chance a game is walked away from (0.1)
  --seed <n>           Random seed, for repeatable runs    (time)
  --allow-remote       Permit a non-localhost --url (it creates real users)
  --help`;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

const HUMANS = /^([1-4])(?:-([1-4]))?$/;

function isKind(value: string): value is LoadKind {
  return value === "tictactoe" || value === "royalty";
}

function isProfile(value: string): value is keyof typeof PROFILES {
  return value === "stress" || value === "realistic";
}

export function parseOptions(argv: Array<string>, defaultSeed: number): ParsedOptions {
  let values;

  try {
    ({ values } = parseArgs({
      args: argv,
      strict: true,
      options: {
        kind: { type: "string", default: "tictactoe" },
        profile: { type: "string" },
        url: { type: "string", default: "http://localhost:3000" },
        origin: { type: "string", default: "http://localhost:3001" },
        tables: { type: "string" },
        duration: { type: "string" },
        ramp: { type: "string", default: "5" },
        think: { type: "string" },
        rematch: { type: "string", default: "0.5" },
        abandon: { type: "string", default: "0.1" },
        illegal: { type: "string" },
        spectate: { type: "string" },
        humans: { type: "string" },
        leave: { type: "string" },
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

  if (!isKind(values.kind)) {
    return {
      ok: false,
      message: `--kind must be tictactoe or royalty (got ${values.kind})\n\n${USAGE}`,
    };
  }

  const { kind, profile } = values;
  let preset: Tunable = kind === "royalty" ? ROYALTY_DEFAULTS : TICTACTOE_DEFAULTS;

  if (profile !== undefined) {
    if (kind !== "royalty") {
      problems.push("--profile is only for --kind royalty");
    } else if (isProfile(profile)) {
      preset = PROFILES[profile];
    } else {
      problems.push(`--profile must be stress or realistic (got ${profile})`);
    }
  }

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

  const humans = (raw: string): HumansRange => {
    const match = HUMANS.exec(raw);
    const min = Number(match?.[1]);
    const max = Number(match?.[2] ?? match?.[1]);

    if (match === null || min > max) {
      problems.push(`--humans must be 1-4 or a range like 1-3 (got ${raw})`);
    }

    return { min, max };
  };

  const options: LoadOptions = {
    kind,
    url: values.url.replace(/\/+$/, ""),
    origin: values.origin,
    tables: count("tables", values.tables ?? preset.tables, 1),
    durationMs: count("duration", values.duration ?? preset.duration, 1) * 1000,
    rampMs: count("ramp", values.ramp, 0) * 1000,
    thinkMs: count("think", values.think ?? preset.think, 0),
    rematch: rate("rematch", values.rematch),
    abandon: rate("abandon", values.abandon),
    illegal: rate("illegal", values.illegal ?? preset.illegal),
    spectate: rate("spectate", values.spectate ?? preset.spectate),
    humans: humans(values.humans ?? preset.humans),
    leave: rate("leave", values.leave ?? preset.leave),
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
