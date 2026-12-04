import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

export type Fetch = (request: Request) => Response | Promise<Response>;

const CONTENT_TYPES = new Map([
  [".js", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".json", "application/json"],
  [".webmanifest", "application/manifest+json"],
  [".map", "application/json"],
  [".txt", "text/plain; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".ico", "image/x-icon"],
  [".webp", "image/webp"],
  [".woff2", "font/woff2"],
]);

// Vite names everything under /assets/ by its content hash.
const IMMUTABLE = "public, max-age=31536000, immutable";

// The file under `root` a URL path names, or null when there's none (or
// the path would leave `root`).
async function clientFile(root: string, pathname: string): Promise<string | null> {
  let decoded: string;

  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }

  const path = resolve(root, `.${decoded}`);

  if (!path.startsWith(root + sep)) {
    return null;
  }

  const found = await stat(path).catch(() => null);

  return found?.isFile() === true ? path : null;
}

// The web app's production server: `vite build`'s client files from
// `clientDir`, and everything else (pages, deep routes, server functions)
// rendered by its SSR handler.
export function staticFirst(clientDir: string, ssr: Fetch): Fetch {
  const root = resolve(clientDir);

  return async (request) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return ssr(request);
    }

    const { pathname } = new URL(request.url);
    const path = await clientFile(root, pathname);

    if (path === null) {
      return ssr(request);
    }

    const headers = new Headers({
      "content-type": CONTENT_TYPES.get(extname(path)) ?? "application/octet-stream",
    });

    if (pathname.startsWith("/assets/")) {
      headers.set("cache-control", IMMUTABLE);
    }

    const body = request.method === "HEAD" ? null : await readFile(path);

    return new Response(body, { headers });
  };
}
