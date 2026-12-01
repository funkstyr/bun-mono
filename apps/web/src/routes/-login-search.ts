import { type } from "arktype";

export type LoginSearch = { redirect?: string };

// Same-origin path only. Rejects external URLs, protocol-relative paths
// (`//evil.com`, which the History API resolves to a remote origin), and
// the rarer `/\\evil.com` form some browsers also coerce.
const sameOriginPath = type("string").narrow(
  (path) => path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\"),
);

// An unusable `redirect` is dropped rather than rejected, so a bad link still
// lands on the login page.
export const loginSearchSchema = type({ "redirect?": "unknown" }).pipe(
  ({ redirect }): LoginSearch => {
    const path = sameOriginPath(redirect);

    return path instanceof type.errors ? {} : { redirect: path };
  },
);
