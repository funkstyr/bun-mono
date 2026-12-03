// One structured Workers Logs line: an object whose fields the dashboard can
// filter on (`event`, `slug`, ...). Never put cards or guest secrets in it.

export type LogFields = Record<string, string | number | boolean | null>;

export type LogLevel = "info" | "warn" | "error";

export function logEvent(event: string, fields: LogFields = {}, level: LogLevel = "info"): void {
  const line = { event, ...fields };

  if (level === "warn") {
    console.warn(line);
  } else if (level === "error") {
    console.error(line);
  } else {
    // oxlint-disable-next-line no-console -- Workers Logs reads console.log; this module is the one place info lines leave the Worker
    console.log(line);
  }
}
