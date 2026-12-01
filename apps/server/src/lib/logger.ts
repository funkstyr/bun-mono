import type { Logger, LoggerOptions } from "pino";
import pino from "pino";

const LOG_LEVELS = [
  "fatal",
  "error",
  "warn",
  "info",
  "debug",
  "trace",
  "silent",
] as const satisfies ReadonlyArray<pino.LevelWithSilent>;

function parseLogLevel(raw: string | undefined): pino.LevelWithSilent {
  if (!raw) {
    return "info";
  }

  const level = LOG_LEVELS.find((l) => l === raw);

  if (level === undefined) {
    throw new Error(`Invalid LOG_LEVEL "${raw}"; expected one of ${LOG_LEVELS.join(", ")}`);
  }

  return level;
}

const logLevel = parseLogLevel(process.env["LOG_LEVEL"]);
const isDevelopment = process.env.NODE_ENV !== "production";

const loggerOptions: LoggerOptions = {
  level: logLevel,
  timestamp: pino.stdTimeFunctions.isoTime,
  base: {
    env: process.env.NODE_ENV || "development",
  },
};

// Pretty transport in dev for readability; raw JSON in prod so log
// aggregators can parse fields.
let logger: Logger;

if (isDevelopment && process.env["PINO_PRETTY"] !== "false") {
  logger = pino({
    ...loggerOptions,
    transport: {
      target: "pino-pretty",
      options: {
        colorize: true,
        translateTime: "SYS:standard",
        ignore: "pid,hostname",
        singleLine: false,
      },
    },
  });
} else {
  logger = pino(loggerOptions);
}

export function createChildLogger(bindings: pino.Bindings): Logger {
  return logger.child(bindings);
}

export { logger };

export default logger;
