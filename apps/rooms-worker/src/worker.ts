import "./arktype-config";

import { isAllowedOrigin, parseAllowedOrigins } from "./origin";
import type { Env } from "./room-object";

export { RoomObject } from "./room-object";

const ROOM_PATH = /^\/ws\/room\/([A-Za-z0-9]{4,32})$/;

// Routes `/ws/room/:slug` to that Room's Durable Object, the same path the
// Bun server serves, so a client only swaps the host to move between them.
export default {
  fetch(request, env): Response | Promise<Response> {
    const url = new URL(request.url);
    const match = ROOM_PATH.exec(url.pathname);
    const slug = match?.[1];

    if (slug === undefined) {
      return new Response("Not found", { status: 404 });
    }

    // Checked here, before the Durable Object is touched, so a refused
    // handshake costs no DO request.
    if (!isAllowedOrigin(request.headers.get("Origin"), parseAllowedOrigins(env.ALLOWED_ORIGINS))) {
      return new Response("Forbidden origin", { status: 403 });
    }

    return env.ROOM.getByName(slug).fetch(request);
  },
} satisfies ExportedHandler<Env>;
