import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

import { e2ePorts } from "./ports";

// The `web` project runs apps/server and apps/web against a throwaway SQLite
// file, on this checkout's ports (ports.ts) so a running `bun dev` (and its local.db) is
// never reused. Every value is set here: dotenv never overrides a set var, so
// a developer's apps/server/.env can't point the run at a real database.

const SERVER_URL = `http://localhost:${e2ePorts.server}`;

export const WEB_URL = `http://localhost:${e2ePorts.web}`;

const dbFile = fileURLToPath(new URL("tmp/web-e2e.db", import.meta.url));

// The web dev server's output, copied here so global teardown can scan it
// (`web-dev-log.ts`): SSR errors there don't fail a page, only the log. tee
// writes to stderr, which Playwright prints (it drops a webServer's stdout).
export const WEB_DEV_LOG = fileURLToPath(new URL("tmp/web-dev.log", import.meta.url));

const serverEnv = {
  DATABASE_URL: `file:${dbFile}`,
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  BETTER_AUTH_URL: SERVER_URL,
  CORS_ORIGIN: WEB_URL,
  NODE_ENV: "test",
  PORT: String(e2ePorts.server),
  // Empty is unset (`emptyStringAsUndefined`): no telemetry export.
  OTEL_EXPORTER_OTLP_ENDPOINT: "",
};

const webEnv = {
  VITE_SERVER_URL: SERVER_URL,
  // Empty is unset: chat Rooms go to the server with a session, not a guest worker.
  VITE_ROOM_HOST: "",
};

export const webStack = [
  {
    // A fresh database each run, migrated by the db package's own script.
    command: `rm -f "${dbFile}"* && mkdir -p "$(dirname "${dbFile}")" && bun --cwd=../../packages/db run db:migrate && bun --cwd=../server src/index.ts`,
    url: SERVER_URL,
    env: serverEnv,
    reuseExistingServer: false,
    timeout: 60_000,
  },
  {
    command: `mkdir -p "$(dirname "${WEB_DEV_LOG}")" && bun --cwd=../web run dev --port ${e2ePorts.web} --strictPort 2>&1 | tee "${WEB_DEV_LOG}" >&2`,
    url: WEB_URL,
    env: webEnv,
    reuseExistingServer: false,
    timeout: 120_000,
  },
];
