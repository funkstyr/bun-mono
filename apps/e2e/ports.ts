import { statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Every port the e2e servers bind, per checkout, so `bun e2e` can run in
// several git worktrees at once. The main checkout keeps the fixed ports
// below; a worktree hashes its path to a base and takes six ports from it;
// E2E_PORT_BASE=<n> sets the base by hand (n … n+5) in any checkout.

export type E2EPorts = Readonly<{
  static: number;
  roomsSite: number;
  roomsWorker: number;
  server: number;
  web: number;
  inspector: number | undefined;
}>;

type PortsInput = { checkout: string; isWorktree: boolean; portBase?: string };

const MAIN_PORTS: E2EPorts = {
  static: 4173,
  roomsSite: 4174,
  roomsWorker: 8788,
  server: 3100,
  web: 3101,
  // wrangler's own default: the first free port from 9229.
  inspector: undefined,
};

// Worktree bases: 1000 slots of ten ports from 20000, below every OS's
// ephemeral range (macOS 49152+, Linux 32768+) and clear of MAIN_PORTS.
const HASHED_BASE_MIN = 20_000;
const HASHED_SLOTS = 1000;
const SLOT_SIZE = 10;

// Unprivileged, with room for the six ports below 65536.
const OVERRIDE_MIN = 1024;
const OVERRIDE_MAX = 65_535 - 5;

export function resolveE2EPorts({ checkout, isWorktree, portBase }: PortsInput): E2EPorts {
  if (portBase !== undefined && portBase !== "") {
    return portsFrom(parsePortBase(portBase));
  }

  if (!isWorktree) {
    return MAIN_PORTS;
  }

  return portsFrom(HASHED_BASE_MIN + (fnv1a(checkout) % HASHED_SLOTS) * SLOT_SIZE);
}

/**
 * The ports for the checkout at `root`. A git worktree's `.git` is a file
 * pointing at the main repository; the main checkout's is a directory.
 */
export function checkoutE2EPorts(root: string, portBase?: string): E2EPorts {
  const isWorktree = statSync(join(root, ".git"), { throwIfNoEntry: false })?.isFile() ?? false;

  return resolveE2EPorts({ checkout: root, isWorktree, portBase });
}

/** This checkout's ports (apps/e2e sits two levels below its root). */
export const e2ePorts = checkoutE2EPorts(
  fileURLToPath(new URL("../..", import.meta.url)),
  process.env.E2E_PORT_BASE,
);

function parsePortBase(text: string): number {
  const base = Number(text);

  if (Number.isInteger(base) && base >= OVERRIDE_MIN && base <= OVERRIDE_MAX) {
    return base;
  }

  throw new Error(
    `E2E_PORT_BASE must be an integer from ${OVERRIDE_MIN} to ${OVERRIDE_MAX}, got "${text}"`,
  );
}

function portsFrom(base: number): E2EPorts {
  return {
    static: base,
    roomsSite: base + 1,
    roomsWorker: base + 2,
    server: base + 3,
    web: base + 4,
    inspector: base + 5,
  };
}

// 32-bit FNV-1a: a stable string hash with no dependencies.
function fnv1a(text: string): number {
  let hash = 0x81_1c_9d_c5;

  for (const char of text) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01_00_01_93) >>> 0;
  }

  return hash;
}
