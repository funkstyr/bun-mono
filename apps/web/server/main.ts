import { fileURLToPath } from "node:url";

import { staticFirst } from "./static-first";
import type { Fetch } from "./static-first";

// The container's entry (`bun server/main.ts` from apps/web): Bun serves this
// module's default export, `vite build`'s client files and SSR on PORT.
const dist = new URL("../dist/", import.meta.url);

// SAFETY: dist/server/server.js is TanStack Start's server entry, emitted by
// `vite build` beside this file in the image; its default export is the
// `{ fetch }` handler createServerEntry returns. It is a build artifact with no
// types, and the runner has no node_modules to parse it with.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- untyped build output, shape fixed by TanStack Start
const entry = (await import(new URL("server/server.js", dist).href)) as {
  default: { fetch: Fetch };
};

export default {
  port: Number(process.env["PORT"] ?? 3000),
  fetch: staticFirst(fileURLToPath(new URL("client/", dist)), (request) =>
    entry.default.fetch(request),
  ),
};
