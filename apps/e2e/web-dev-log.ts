import { existsSync, readFileSync } from "node:fs";
import { stripVTControlCharacters } from "node:util";

import { WEB_DEV_LOG } from "./web-stack";

// `vite dev` with `ssr.noExternal: true` (ADR-0012) inlines every server
// dependency, and its module runner evaluates each one as ESM. A CommonJS
// dependency then throws one of these. The page still answers 200,
// so no spec fails; only the dev server's log shows it (#196). The fix is
// `DEV_SSR_COMMON_JS` in apps/web/vite.config.ts. Each match keeps the next
// line, the stack frame that names the package.
const COMMON_JS_IN_ESM =
  /ReferenceError: (?:module|exports|require|__dirname|__filename) is not defined\b.*(?:\n.*)?/g;

export default function webDevLog(): void {
  if (!existsSync(WEB_DEV_LOG)) {
    return;
  }

  const log = stripVTControlCharacters(readFileSync(WEB_DEV_LOG, "utf8"));
  const errors = log.match(COMMON_JS_IN_ESM);

  if (errors) {
    throw new Error(
      `The web dev server evaluated CommonJS as ESM in SSR. Add the package to \`DEV_SSR_COMMON_JS\` in apps/web/vite.config.ts:\n\n${[...new Set(errors)].join("\n\n")}`,
    );
  }
}
