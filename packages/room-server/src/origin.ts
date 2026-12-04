// `ALLOWED_ORIGINS` is a comma-separated list of origins (scheme + host +
// port), e.g. "https://funkstyr.me,http://funkstyr.me". An entry may hold one
// `*`, standing for exactly one non-empty DNS label (letters, digits,
// hyphens; never a dot), so "https://*-projects-static.acme.workers.dev"
// admits every Preview of that Worker and nothing deeper, on no other scheme
// or port. An entry with more than one `*` matches nothing.
export function parseAllowedOrigins(value: string | undefined): ReadonlyArray<string> {
  if (value === undefined) {
    return [];
  }

  return value
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin !== "");
}

const DNS_LABEL_PART = /^[a-z0-9-]+$/i;

// Browsers always send `Origin` on a WebSocket handshake and pages can't
// forge it, so this keeps other sites from opening Rooms on this Worker.
// Non-browser clients can still set any Origin; this is not authentication.
export function isAllowedOrigin(origin: string | null, allowed: ReadonlyArray<string>): boolean {
  return origin !== null && allowed.some((entry) => matchesEntry(origin, entry));
}

function matchesEntry(origin: string, entry: string): boolean {
  const parts = entry.split("*");

  if (parts.length === 1) {
    return origin === entry;
  }

  if (parts.length !== 2) {
    return false;
  }

  const [prefix = "", suffix = ""] = parts;

  const fits =
    origin.length > prefix.length + suffix.length &&
    origin.startsWith(prefix) &&
    origin.endsWith(suffix);

  return fits && DNS_LABEL_PART.test(origin.slice(prefix.length, origin.length - suffix.length));
}
