import { createEnv } from "@t3-oss/env-core";
import { config as loadDotenv } from "dotenv";
import { z } from "zod";

loadDotenv();

export const env = createEnv({
  server: {
    DATABASE_URL: z.string().min(1),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    CORS_ORIGIN: z.url(),
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    // OTLP/HTTP base URL of an OpenTelemetry Collector (e.g. the local stack in
    // `infra/observability`, http://localhost:4318). Unset: telemetry is off.
    OTEL_EXPORTER_OTLP_ENDPOINT: z.url().optional(),
    OTEL_SERVICE_NAME: z.string().min(1).default("projects-server"),
    // Folder for finished Royalty Game archives (e.g. .data/royalty-games).
    // Unset: Games aren't archived.
    ROYALTY_ARCHIVE_DIR: z.string().min(1).optional(),
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
});
