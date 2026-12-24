# Observability dashboard

The dashboard lives at `/_yatta` (development by default; in production it
needs `YATTA_OBSERVE_TOKEN`). It is one self-contained HTML page — no CDN,
no external assets — so it still works during an incident.

## Views

- **Cockpit** — health strip (requests, error rate, status mix, slowest
  endpoint, in-flight, slow queries), Apdex/CPU/heap/event-loop/issue KPIs,
  throughput and latency charts, subsystem own-time, endpoint Apdex,
  in-flight requests.
- **Issues** — grouped errors with resolve/ignore/reopen, stack, breadcrumbs,
  request, and trace waterfall in the drawer.
- **Traces** — filter by method, status class, and text; sort newest,
  slowest, or fastest; click for the span waterfall.
- **Analysis** — incident likely-cause with confidence, evidence coverage and
  unknowns kept visible; SLO cards with error-budget and burn rate; service
  map edges with limitations; what changed in the latest release; release
  health; memory trend; job health; N+1 query findings.
- **Slow Queries, Hardware, Database, Jobs & DLQ, Cache, Realtime, Mail** —
  subsystem state, with guarded actions (replay/purge dead jobs, flush cache)
  behind confirmation + idempotency and recorded in the audit log.
- **Audit Log** — operator actions, filterable from the global search.
- **Logs** — level chips, pause/resume, download, clear view.

## Controls

- Live SSE stream with polling fallback; pause/resume from the LIVE pill.
- Auto-refresh interval (live / 2s / 5s / 15s / 60s), refresh-now,
  compact/comfortable density, and one-click JSON snapshot export
  (telemetry + analysis).
- Global search filters the current view; `/` focuses it.
- Command palette (`Ctrl/Cmd+K`): jump to any view, open a trace, explain a
  fingerprint, export an incident report, save a golden trace.

Confidence in Analysis ranks suspects against each other; it is not a
probability, and the unknowns column says what the data cannot answer.

## Runtime control

The **Runtime Control** view edits live settings without a restart: log
level, trace sample rate (0 pauses tracing), slow-query threshold and mode,
and feature flags. Read flags in code with `observer.flag("name")`; seed them
with `featureFlags: { beta: false }` in the observer config. Patches are
validated whole — an invalid value rejects the entire patch — and every
change lands in the audit log as `runtime.update`.

API: `GET /_yatta/api/runtime` returns the live state (no secrets);
`POST /_yatta/api/runtime` with a JSON patch applies it.

## Security & speed

- Writes require the `x-yatta-observe: 1` header (a cross-site form cannot
  set it) and a same-origin `Origin` when one is sent — CSRF is refused
  before any work runs. Bodies over 64 KB are rejected.
- Rate limits per client: 600 reads/min, 60 writes/min, then `429`.
- Dashboard responses carry CSP (`frame-ancestors 'none'`), `nosniff`,
  `no-referrer`, and `no-store`. The dashboard API key is compared in
  constant time.
- Telemetry is cached for 250 ms and served with an ETag, so polling
  dashboards get `304` instead of a full buffer walk. Live updates still
  stream over SSE.


Dashboard design: monochrome surfaces with one teal accent (red/amber only for status), no gradients. Overview has a 15/30/60-minute window, throughput/latency/error-rate charts with axes, health indicators (process, database, cache, jobs, memory, event loop), and endpoint sorting. Runtime Control adds baseline-window editing and Quiet/Normal/Incident presets; every preset is a validated, audit-logged runtime patch.

## App graph, health, redaction (NestJS-inspired)

Studied `nestjs/nest` first (inspector graph, discovery, logger redaction);
Terminus-style health shape. Applied as Yatta's own implementation:

- **App Graph** view + `GET /_yatta/api/graph` — serialized
  nodes/edges/entrypoints inferred from real spans (last 60 min): routes
  are entrypoints, subsystems/services are nodes, edges carry calls,
  errors and p95. Status is `partial` until traffic is seen. Filter by
  node type or global search; edge width = calls, red = errors.
- **Health** `GET /_yatta/api/health?type=liveness|readiness` — per-
  indicator `details` (process, event loop, memory; readiness adds
  attached subsystems), `error` naming the failed core indicators, and
  `503` when a core indicator is down. Unattached optional subsystems
  are shown `down` in details but do not fail readiness.
- **Log redaction keys** — seed with `redactKeys: ["ssn"]` in observer
  config or edit live in Runtime Control (comma list). Matching is
  case-insensitive at any depth in log context, on top of the built-in
  sensitive-key masking. Validated and audit-logged like every runtime
  patch.
