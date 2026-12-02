import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

type ImportMetaEnvRecord = Record<string, string | boolean | undefined>;

export const env = createEnv({
  clientPrefix: "VITE_",
  client: {
    VITE_SERVER_URL: z.url().default("http://localhost:3000"),
    // When set, tic-tac-toe Rooms connect here (the Cloudflare rooms-worker)
    // as signed-out guests, instead of to `VITE_SERVER_URL` with a session.
    VITE_ROOM_HOST: z.url().optional(),
  },
  // SAFETY: this module is only consumed by Vite-bundled apps, where Vite
  // defines `import.meta.env` as a flat object of string/boolean values
  // (`VITE_*` vars plus MODE/DEV/PROD/SSR). This package has no `vite/client`
  // types to describe that, so the shape is stated here.
  runtimeEnv: (import.meta as ImportMeta & { env: ImportMetaEnvRecord }).env,
  emptyStringAsUndefined: true,
});
