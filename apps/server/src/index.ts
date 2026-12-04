// First, so the OpenTelemetry SDK is registered before any module below asks
// the API for a meter (see telemetry.ts).
// oxlint-disable-next-line import/no-unassigned-import -- evaluated for its side effect: it must run before every other import
import "./telemetry";

import { devToolsMiddleware } from "@ai-sdk/devtools";
import { google } from "@ai-sdk/google";
import { httpInstrumentationMiddleware } from "@hono/otel";
import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { OpenAPIReferencePlugin } from "@orpc/openapi/plugins";
import { onError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import { ResponseHeadersPlugin } from "@orpc/server/plugins";
import { ZodToJsonSchemaConverter } from "@orpc/zod/zod4";
import { convertToModelMessages, safeValidateUIMessages, streamText, wrapLanguageModel } from "ai";
import { type } from "arktype";
import type { ServerWebSocket } from "bun";
import { Hono } from "hono";
import { createBunWebSocket } from "hono/bun";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import type { WSMessageReceive } from "hono/ws";

import { createContext } from "@projects/api/context";
import { appRouter } from "@projects/api/routers/index";
import { auth } from "@projects/auth";
import { env } from "@projects/env/server";
import { isAllowedOrigin } from "@projects/room-server/origin";
import { registerRoomKinds } from "@projects/room-server/room-kinds";
import {
  iterateActors,
  observeActiveRooms,
  setSignalSink,
} from "@projects/room-server/room-registry";
import { startTtlSweeper } from "@projects/room-server/ttl";
import {
  authoriseRoomUpgrade,
  buildAuthRevalidator,
  closeAllRoomConnections,
  onRoomClose,
  onRoomMessage,
  onRoomOpen,
} from "@projects/room-server/ws-upgrade";
import type { RoomUpgradeContext, WsClose, WsSend } from "@projects/room-server/ws-upgrade";
import { royaltyRoomKind } from "@projects/royalty/room";
import { tictactoeRoomKind } from "@projects/tic-tac-toe/room";

import { royaltyArchiveSink } from "./royalty-archive-sink";
import { shutdownTelemetry, telemetryEnabled } from "./telemetry";

// The game kinds this server hosts besides chat (room-server's own).
registerRoomKinds([royaltyRoomKind, tictactoeRoomKind]);

const { upgradeWebSocket, websocket } = createBunWebSocket<ServerWebSocket<RoomUpgradeContext>>();

if (env.ROYALTY_ARCHIVE_DIR !== undefined) {
  setSignalSink(royaltyArchiveSink(env.ROYALTY_ARCHIVE_DIR));
}

const app = new Hono();

if (telemetryEnabled) {
  app.use(
    httpInstrumentationMiddleware({
      serviceName: env.OTEL_SERVICE_NAME,
      // Path only: query strings stay out of the trace backend.
      getUrlFull: (c) => {
        const url = new URL(c.req.url);

        return `${url.origin}${url.pathname}`;
      },
    }),
  );
}

app.use(logger());

app.use(
  "/*",
  cors({
    origin: env.CORS_ORIGIN,
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);

app.on(["POST", "GET"], "/api/auth/*", (c) => auth.handler(c.req.raw));

export const apiHandler = new OpenAPIHandler(appRouter, {
  plugins: [
    new ResponseHeadersPlugin(),
    new OpenAPIReferencePlugin({
      schemaConverters: [new ZodToJsonSchemaConverter()],
    }),
  ],
  interceptors: [
    onError((error) => {
      console.error(error);
    }),
  ],
});

export const rpcHandler = new RPCHandler(appRouter, {
  // Lets a procedure set response headers (`context.resHeaders`), such as the
  // session cookie better-auth issues on a password change.
  plugins: [new ResponseHeadersPlugin()],
  interceptors: [
    onError((error) => {
      console.error(error);
    }),
  ],
});

app.use("/*", async (c, next) => {
  const context = await createContext({ context: c });

  const rpcResult = await rpcHandler.handle(c.req.raw, {
    prefix: "/rpc",
    context,
  });

  if (rpcResult.matched) {
    return c.newResponse(rpcResult.response.body, rpcResult.response);
  }

  const apiResult = await apiHandler.handle(c.req.raw, {
    prefix: "/api-reference",
    context,
  });

  if (apiResult.matched) {
    return c.newResponse(apiResult.response.body, apiResult.response);
  }

  return next();
});

// Awaits fire-and-forget work so a rejection is logged instead of escaping
// as an unhandled rejection.
async function reportFailure(label: string, work: Promise<void>): Promise<void> {
  try {
    await work;
  } catch (error) {
    console.error(label, error);
  }
}

// The chat UI posts `{ messages, ...transportFields }`; only `messages` is used.
const aiChatBody = type({ "messages?": "unknown[]" });

app.post("/ai", async (c) => {
  const body = aiChatBody(await c.req.json<unknown>());

  if (body instanceof type.errors) {
    return c.json({ error: body.summary }, 400);
  }

  const validated = await safeValidateUIMessages({ messages: body.messages ?? [] });

  if (!validated.success) {
    return c.json({ error: validated.error.message }, 400);
  }

  const model = wrapLanguageModel({
    model: google("gemini-2.5-flash"),
    middleware: devToolsMiddleware(),
  });

  const result = streamText({
    model,
    messages: await convertToModelMessages(validated.data),
  });

  return result.toUIMessageStreamResponse();
});

// `cors()` doesn't cover a WebSocket handshake, and the upgrade authenticates
// by cookie, so a page on another origin (even a sibling subdomain the cookie
// reaches) could open a Room as the signed-in User. Browsers always send
// `Origin` and pages can't forge it: refuse anything but the web app's.
const roomOrigins = [new URL(env.CORS_ORIGIN).origin];

app.get(
  "/ws/room/:slug",
  async (c, next) => {
    if (!isAllowedOrigin(c.req.header("Origin") ?? null, roomOrigins)) {
      return c.text("Forbidden origin", 403);
    }

    return next();
  },
  upgradeWebSocket(async (c) => {
    const slug = c.req.param("slug") ?? "";
    const result = await authoriseRoomUpgrade(c.req.raw, slug);

    if (!result.ok) {
      const closeCode = result.status === 401 ? 4401 : 4404;

      return {
        onOpen: (_ev, ws) => ws.close(closeCode, result.reason),
      };
    }

    const ctx = result.ctx;
    // Captured at handshake; closure is invoked by the actor on every Member
    // intent (cached ~60s) to detect cookie revocation / session expiry.
    const revalidateAuth = buildAuthRevalidator(c.req.raw);

    // Bun's WS may surface `string`, `Blob`, or `ArrayBuffer`. Strings reach
    // `onRoomMessage` before this function's first `await`, so back-to-back
    // intents keep arrival order; binary frames are decoded via UTF-8.
    const handleRoomFrame = async (
      data: WSMessageReceive,
      send: WsSend,
      close: WsClose,
    ): Promise<void> => {
      const raw =
        data instanceof Blob || data instanceof ArrayBuffer || data instanceof SharedArrayBuffer
          ? await new Response(data).text()
          : data;

      await onRoomMessage(ctx, raw, send, close);
    };

    return {
      // Hono's WS callbacks are fire-and-forget (`void` return), so each async
      // handler owns its error reporting instead of leaking a rejection.
      onOpen: (_ev, ws) => {
        void reportFailure(
          "room ws: open failed",
          onRoomOpen(
            ctx,
            (s) => ws.send(s),
            (code, reason) => ws.close(code, reason),
            {},
            revalidateAuth,
          ),
        );
      },
      onMessage: (event, ws) => {
        void reportFailure(
          "room ws: message failed",
          handleRoomFrame(
            event.data,
            (s) => ws.send(s),
            (code, reason) => ws.close(code, reason),
          ),
        );
      },
      onClose: () => onRoomClose(ctx),
    };
  }),
);

app.get("/", (c) => {
  return c.text("OK");
});

// Only start the periodic sweeper when this module is the entry point —
// importing it for tests, type-checking, or doc generation must not spin
// up a background timer.
if (import.meta.main) {
  const sweeper = startTtlSweeper(iterateActors);
  observeActiveRooms();

  // A signal listener replaces the default exit, so wind down, then exit.
  // Closing the Rooms records every Member as offline (1001: clients
  // reconnect); otherwise they'd stay "online" in the db and never be swept.
  let shuttingDown = false;

  const shutdown = (): void => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    sweeper.stop();

    void reportFailure("rooms: shutdown failed", closeAllRoomConnections(1001, "server_shutdown"))
      .then(() => reportFailure("telemetry: shutdown failed", shutdownTelemetry()))
      .finally(() => process.exit(0));
  };

  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}

export default {
  fetch: app.fetch,
  websocket,
};
