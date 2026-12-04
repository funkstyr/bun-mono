// A port nothing is listening on, for an integration test's server.
//
// The tests set BETTER_AUTH_URL and CORS_ORIGIN from the port before they import
// ../src/index (`@projects/env/server` reads them at module load), so the port
// must be known before the real server starts: bind port 0, read back what the
// OS picked, release it. Another process could take it in the gap before the
// test rebinds it, which is far rarer than two worktrees sharing a fixed port.
export async function freePort(): Promise<number> {
  const probe = Bun.serve({ port: 0, fetch: () => new Response() });
  const { port } = probe;

  await probe.stop(true);

  if (port === undefined) {
    throw new Error("Bun.serve on port 0 reported no port");
  }

  return port;
}
