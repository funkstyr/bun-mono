import type { Attributes, Meter } from "@opentelemetry/api";
import { MeterProvider, MetricReader } from "@opentelemetry/sdk-metrics";

// A reader tests pull from on demand, instead of exporting on a timer.
class ManualReader extends MetricReader {
  protected override onForceFlush(): Promise<void> {
    return Promise.resolve();
  }

  protected override onShutdown(): Promise<void> {
    return Promise.resolve();
  }
}

export type DataPointView = { attributes: Attributes; value: unknown };

export type TestMeter = {
  meter: Meter;
  // Every data point recorded so far for the named instrument.
  points: (name: string) => Promise<Array<DataPointView>>;
};

export function makeTestMeter(): TestMeter {
  const reader = new ManualReader();
  const provider = new MeterProvider({ readers: [reader] });

  return {
    meter: provider.getMeter("test"),
    points: async (name) => {
      const { resourceMetrics } = await reader.collect();
      const metrics = resourceMetrics.scopeMetrics.flatMap((s) => s.metrics);
      const found = metrics.find((m) => m.descriptor.name === name);

      return (found?.dataPoints ?? []).map((p) => ({ attributes: p.attributes, value: p.value }));
    },
  };
}
