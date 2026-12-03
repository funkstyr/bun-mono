# infra/observability

Local observability stack for the projects apps: **OTel Collector → Prometheus (metrics) + Tempo (traces) → Grafana**. One set of config files backs both Docker Compose and Kubernetes (kustomize). See ADR-0009.

## Layout

```
infra/observability/
├── compose.yaml                 # Docker Compose (OrbStack / Docker Desktop)
├── kustomization.yaml           # k8s base: ConfigMaps generated from the files below
├── k8s/                         # Deployments + Services (same names as Compose services)
├── otel-collector/config.yaml   # OTLP in (4317 gRPC, 4318 HTTP) → Prometheus + Tempo
├── prometheus/prometheus.yaml   # OTLP receiver config (no scrape targets)
├── tempo/tempo.yaml             # Single-binary Tempo, local storage
└── grafana/
    ├── provisioning/            # Datasources (Prometheus, Tempo) + dashboard provider
    └── dashboards/
        ├── rooms.json           # "Rooms": health and engagement for every Room kind
        ├── royalty.json         # "Royalty": how people play — titles by table, pass rate, hand types, decision time, leave rate
        └── tictactoe.json       # "Tic-tac-toe": outcomes, rematches, game length
```

## Run it

**Docker Compose**

```sh
bun obs:up                     # Grafana http://localhost:3002, Prometheus :9090, Tempo :3200
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318 bun dev:server
bun obs:down                   # add -v to the compose command to wipe data
```

**Kubernetes (kind, OrbStack, Docker Desktop…)**

```sh
kubectl apply -k infra/observability
kubectl -n observability port-forward svc/otel-collector 4318:4318
kubectl -n observability port-forward svc/grafana 3002:3000
```

## What's measured

| Metric (Prometheus name)               | Type      | From           | Labels                                                 |
| -------------------------------------- | --------- | -------------- | ------------------------------------------------------ |
| `room_created_total`                   | counter   | `packages/api` | `room_kind`                                            |
| `room_active`                          | gauge     | room-registry  | `room_kind`                                            |
| `room_connections`                     | gauge     | RoomActor      | `room_kind`                                            |
| `room_joins_total`                     | counter   | RoomActor      | `room_kind`, `room_role` (member/spectator)            |
| `room_intents_total`                   | counter   | RoomActor      | `room_kind`, `room_intent_kind`, `_outcome`, `_reason` |
| `room_intent_duration_milliseconds`    | histogram | RoomActor      | `room_kind`, `room_intent_kind`                        |
| `room_events_total`                    | counter   | RoomActor      | `room_kind`, `room_event_kind` (durable events)        |
| `room_games_started_total`             | counter   | RoomActor      | `room_kind`                                            |
| `room_games_finished_total`            | counter   | RoomActor      | `room_kind`, `room_game_outcome`                       |
| `room_game_duration_seconds`           | histogram | RoomActor      | `room_kind`, `room_game_outcome`                       |
| `room_game_moves`                      | histogram | RoomActor      | `room_kind`, `room_game_outcome`                       |
| `http_server_request_duration_seconds` | histogram | `@hono/otel`   | `http_route`, `http_response_status_code`              |

Game metrics come from each kind's reducer reporting `GameSignal`s (`@projects/room-protocol/room-kind`); the actor counts them. A new game kind gets the shared game metrics by returning `signals`, then can add its own dashboard next to `tictactoe.json`, linked to and from Rooms. Royalty also reports `royalty.*` signals that feed its own `royalty_*` metrics through its kind module's `metrics` hook (`packages/royalty/src/room-kind/metrics.ts`); `royalty.json` shows the same KPIs as the production Analytics Engine queries (`bun analytics:royalty`).

To fill the dashboards with realistic traffic, run `bun load` (see `apps/server/CLAUDE.md`). Its end-of-run report should match the counters here.

Traces: one span per HTTP request and one `room.intent <kind>` span per Member intent.

## Gotchas

- **Edit config here once.** Compose mounts these files and kustomize turns them into ConfigMaps; service names match, so nothing forks.
- **Count panels use `increase(x[$__range] anchored)`**, which gives exact counts. Plain `increase()` extrapolates and reads e.g. 5.34 games when 4 were played.
- Histogram buckets are cumulative (`le="6"` includes 5-move games). To show a count per bucket, subtract adjacent buckets, as the moves panel does.
- Prometheus runs with `created-timestamp-zero-ingestion`, so `increase()` counts a series' first events. Without it, low-traffic KPIs read 0.
- Metric names come from OTel names: dots become underscores, counters get `_total`, the unit becomes a suffix (`ms` → `_milliseconds`) and `{curly}` units are dropped.
- The k8s base is for **local** clusters: `emptyDir` storage and anonymous-admin Grafana. A hosted overlay needs PVCs, real Grafana auth and object storage for Tempo.
- The Cloudflare rooms-worker isn't wired in yet. Workers can export OTLP to a reachable Collector endpoint, which needs a hosted Collector.
