import { context, metrics, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-proto";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { MeterProvider, PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";
import { BatchSpanProcessor, TracerProvider } from "@opentelemetry/sdk-trace";

import { env } from "@projects/env/server";

// How often metrics are pushed to the Collector. Short enough that a local
// dashboard moves while you click around.
const METRIC_EXPORT_INTERVAL_MS = 15_000;

// Registers the OpenTelemetry SDK globally so every `@opentelemetry/api`
// meter and tracer in the app (room-server, api routers, the Hono
// middleware) exports over OTLP/HTTP. Must run before any of them asks for a
// meter: the metrics API has no proxy, so an early meter stays a no-op.
function startTelemetry(endpoint: string): () => Promise<void> {
  const resource = resourceFromAttributes({
    "service.name": env.OTEL_SERVICE_NAME,
    // One per process, so two servers (or a restart) never write the same
    // series. Prometheus turns it into the `instance` label.
    "service.instance.id": crypto.randomUUID(),
    "deployment.environment.name": env.NODE_ENV,
  });

  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());

  const tracerProvider = new TracerProvider({
    resource,
    spanProcessors: [
      new BatchSpanProcessor({ exporter: new OTLPTraceExporter({ url: `${endpoint}/v1/traces` }) }),
    ],
  });

  trace.setGlobalTracerProvider(tracerProvider);

  const meterProvider = new MeterProvider({
    resource,
    readers: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({ url: `${endpoint}/v1/metrics` }),
        exportIntervalMillis: METRIC_EXPORT_INTERVAL_MS,
      }),
    ],
  });

  metrics.setGlobalMeterProvider(meterProvider);

  return async () => {
    await Promise.all([tracerProvider.shutdown(), meterProvider.shutdown()]);
  };
}

const endpoint = env.OTEL_EXPORTER_OTLP_ENDPOINT;

export const telemetryEnabled: boolean = endpoint !== undefined;

// Flushes buffered spans and metrics; a no-op when telemetry is off.
export const shutdownTelemetry: () => Promise<void> =
  endpoint === undefined ? () => Promise.resolve() : startTelemetry(endpoint);
