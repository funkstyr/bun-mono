// Where the web server itself reaches apps/server. That may differ from the
// browser's URL (VITE_SERVER_URL): in docker-compose, localhost is the web
// container itself, so compose sets SERVER_URL, read at run time.
export const authServerUrl = (
  runtimeEnv: Readonly<Record<string, string | undefined>>,
  browserServerUrl: string,
): string => runtimeEnv["SERVER_URL"] || browserServerUrl;
