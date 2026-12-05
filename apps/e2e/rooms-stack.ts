import { e2ePorts } from "./ports";

// Multiplayer specs (tests/rooms, and the @pr-media Room flows) play guest
// Rooms against a local rooms-worker. Both servers for them are local-only:
// the worker runs in wrangler's local runtime, and the static bundle for
// these specs is built with VITE_ROOM_HOST pointing at it, never at the
// deployed worker.
const ROOMS_WORKER_URL = `http://localhost:${e2ePorts.roomsWorker}`;

export const ROOMS_SITE_URL = `http://localhost:${e2ePorts.roomsSite}/projects/`;

const ROOMS_SITE_ORIGIN = new URL(ROOMS_SITE_URL).origin;

const inspectorFlag =
  e2ePorts.inspector === undefined ? "" : ` --inspector-port ${e2ePorts.inspector}`;

export const roomsStack = [
  {
    command: `bun --cwd=../rooms-worker x wrangler dev --port ${e2ePorts.roomsWorker}${inspectorFlag} --var ALLOWED_ORIGINS:${ROOMS_SITE_ORIGIN}`,
    url: `${ROOMS_WORKER_URL}/lobby?kind=royalty`,
    // Without an allowed Origin the Lobby answers 403, which Playwright
    // still counts as the server being up.
    reuseExistingServer: false,
    timeout: 120_000,
  },
  // A second preview of apps/static: Vite allows one per project unless
  // its lock is bypassed.
  {
    command: `bun --cwd=../static x vite build --outDir dist-rooms && bun --cwd=../static x vite preview --outDir dist-rooms --port ${e2ePorts.roomsSite} --strictPort --bypass-lock`,
    env: { VITE_ROOM_HOST: ROOMS_WORKER_URL },
    url: ROOMS_SITE_URL,
    reuseExistingServer: false,
    timeout: 180_000,
  },
];
