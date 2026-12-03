// `ALLOWED_ORIGINS` is a comma-separated list of exact origins
// (scheme + host + port), e.g. "https://funkstyr.me,http://funkstyr.me".
export function parseAllowedOrigins(value: string | undefined): ReadonlyArray<string> {
  if (value === undefined) {
    return [];
  }

  return value
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin !== "");
}

// Browsers always send `Origin` on a WebSocket handshake and pages can't
// forge it, so this keeps other sites from opening Rooms on this Worker.
// Non-browser clients can still set any Origin; this is not authentication.
export function isAllowedOrigin(origin: string | null, allowed: ReadonlyArray<string>): boolean {
  return origin !== null && allowed.includes(origin);
}
