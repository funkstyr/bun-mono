---
status: accepted
---

# Observability: OpenTelemetry everywhere, one Collector, Prometheus + Tempo + Grafana

Apps emit OpenTelemetry (OTLP) and nothing vendor-specific. Libraries (`room-server`, `api`) depend only on `@opentelemetry/api`, so their instruments are no-ops until an app registers the SDK; `apps/server` does so when `OTEL_EXPORTER_OTLP_ENDPOINT` is set. Everything goes to **one OTel Collector**, which forwards metrics to **Prometheus** (native OTLP receiver) and traces to **Tempo**, with **Grafana** on top and dashboards provisioned from JSON in the repo. The stack lives in `infra/observability` and runs on Docker Compose and on Kubernetes from the same config files. Kubernetes is the intended hosted target, even though prod Rooms run on Cloudflare Durable Objects for now.

## Considered Options

- **Grafana Cloud free tier, no local stack** — rejected as the starting point. It needs no infra, but a local stack is wanted for development and as the start of a hosted Kubernetes deployment. Grafana Cloud stays a drop-in option: point the Collector's exporters at it.
- **`grafana/otel-lgtm` all-in-one image** — rejected. It's the quickest local start, but it doesn't match how a cluster runs these services, so the config wouldn't carry over to Kubernetes.
- **Apps export straight to Prometheus/Tempo (no Collector)** — rejected. The Collector is the single OTLP ingress: backends can change, and sampling, batching and credentials can be added without touching apps, and the Cloudflare Worker's OTLP export has one place to point.
- **Prometheus scraping a `/metrics` endpoint on the app** — rejected. Push via OTLP works the same for the Bun server and for Workers, which can't be scraped.
- **Helm charts for the k8s side now** — deferred. Kustomize over plain manifests reuses the Compose config files verbatim. Revisit at hosting time (e.g. kube-prometheus-stack, Tempo distributed).
- **Loki for logs now** — deferred. Nothing ships structured logs over OTLP yet; adding Loki is one Collector pipeline when something does.
- **Bun RoomActor-only metrics** — rejected in favour of instrumenting at the Room-actor boundary in protocol terms (intent kind, outcome, reason, event kind), so the Cloudflare `RoomObject` can emit the same names later.

## Consequences

- The metrics API has no proxy provider. `apps/server` imports `./telemetry` first, and the SIGTERM handler must call `process.exit` after flushing.
- Each process sets `service.instance.id`, so restarts and replicas never overwrite each other's series.
- Prometheus needs `--enable-feature=created-timestamp-zero-ingestion`, or the KPI panels undercount low-traffic series.
- Room KPIs are defined once (see `infra/observability/CLAUDE.md`) and labelled by Room kind, so Royalty and later kinds appear without dashboard changes.
- A hosted cluster needs an overlay: persistent volumes, Grafana auth, object storage for Tempo, and an ingress for the Collector so Workers can export to it.
