// better-auth's server API reports cookie changes (a new session, a cleared
// cache) as `Set-Cookie` on its returned headers. Copy each one, unmerged,
// onto the oRPC response so the browser actually receives them.
export function forwardSetCookies(from: Headers, to: Headers): void {
  for (const cookie of from.getSetCookie()) {
    to.append("Set-Cookie", cookie);
  }
}
