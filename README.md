<p align="center">
  <img src="https://raw.githubusercontent.com/psrockstar098/yatta.js/main/logo.png" alt="Yatta" width="640" />
</p>

# Yatta — the backend framework for Bun

Yatta is a batteries-included backend framework for [Bun](https://bun.com):
routing, a type-safe ORM over five embedded databases, auth, jobs, cache,
storage, mail, realtime, and observability in one package. No build step,
no database server, no account — TypeScript runs directly on Bun's native
primitives (`Bun.serve`, `bun:sqlite`, WebSockets, `Bun.password`).

[![CI](https://github.com/psrockstar098/yatta.js/actions/workflows/ci.yml/badge.svg)](https://github.com/psrockstar098/yatta.js/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/yatta.js)](https://www.npmjs.com/package/yatta.js)
[![license](https://img.shields.io/npm/l/yatta.js)](./LICENSE)
[![Benchmarks](https://img.shields.io/badge/benchmarks-view_results-blue)](./BENCHMARKS.md)

**Batteries-included backend for Bun · MIT**
Docs: [yatta.js.org](https://yatta.js.org)

## Quickstart

```bash
bunx yatta.js new my-app
cd my-app && bun install && bun run dev
```

```ts
import { createAPI, API } from "yatta.js/api";
const api = createAPI("/api");
api.get("/hello", () => API.json({ hello: "world" }));
Bun.serve({ port: 4000, fetch: (req) => api.handle(req, {}) });
```

Auth, database, jobs, cache, storage, mail, realtime, observability —
built in, no extra services to run.

## Features

- [x] **Routing** — onion middleware, typed params, schema validation (Zod/Valibot/ArkType), CORS, cookies, streaming, typed client. [Docs](https://yatta.js.org/docs)
- [x] **Database** — one ORM, five embedded drivers (below): relations, transactions, FTS search, migrations, cross-driver copy, backup/restore. [Docs](docs/adapters.md)
- [x] **Auth** — Argon2id, rotating JWTs, sessions, TOTP 2FA, WebAuthn passkeys, API keys, RBAC
- [x] **Jobs** — queue, worker pools, cron, event bus, leases, DLQ, backoff
- [x] **Cache** — L1 LRU + SQLite L2, singleflight, stale-while-revalidate, tag invalidation
- [x] **Native Zig + Drak + BEAT** — prebuilt native binaries ship with Yatta (no Zig/Drak install): routing, cache, jobs, events, reliability, observability, HTTP/HTTPS server (TLS 1.3 + WebSocket in Zig), HTTPS client and a native BEAT client via Bun FFI, Bun.serve/JS fallback always (`yatta.js/native`). [Docs](docs/native.md)
- [x] **BEAT** — optional [BEAT](https://github.com/psrockstar098/BEAT) server as shared L2 cache, cluster event bus and rate limiter across instances (`yatta.js/beat`). [Docs](docs/beat.md)
- [x] **Storage** — local + S3 drivers, range streaming, HMAC signed URLs
- [x] **Mail** — SMTP / Resend / Postmark / SendGrid / SES / Gmail, templates, unsubscribe
- [x] **Realtime** — SSE + WebSocket, topic pub/sub, backpressure
- [x] **Observability** — tracing, metrics, logs, issue grouping, SLOs, incident analysis, dashboard at `/_yatta`. [Docs](docs/observability.md)
- [x] **Runtime** — hardware-aware worker runtime; CPU work off the I/O loop
- [x] **Reliability** — resilience policies, idempotency keys, signed webhooks, HTTP client, i18n, Standard Schema validation, route-conflict detection, HTTP QUERY. [Docs](docs/reliability.md)

Each engine imports on its own: `yatta.js/api`, `yatta.js/db`, `yatta.js/auth`, …

OAuth 2.0 + OIDC (`/oauth/*`) mounts before your routes, but only when
configured: set `OAUTH_CLIENTS` (JSON list) or `OAUTH_ENABLED=1`.
Details: [docs/protocols-1.0.5.md](docs/protocols-1.0.5.md).
MCP, WebDAV, gRPC-Web, DNS-over-HTTPS and WebFinger were removed in
1.1.0 (breaking) — see [CHANGELOG.md](CHANGELOG.md).

## Quick Start

```bash
bunx yatta.js new my-app
cd my-app && bun install && bun run dev
```

Or add it to an existing project (requires Bun >= 1.5.0):

```bash
bun add yatta.js
```

## Getting Started

```ts
import { createAPI, API, HttpError } from "yatta.js/api";
import { createDatabase, col } from "yatta.js/db";

const schema = {
  users: {
    id: col.id(),
    name: col.text().searchable(),
    age: col.integer(),
    active: col.boolean(),
    createdAt: col.createdAt(),
  },
};

const db = createDatabase({ path: "Database/app.db", schema });
const api = createAPI("/api");

api.get("/users/:id", async (ctx) => {
  const user = await db.users.findById(ctx.params.id);
  if (!user) throw new HttpError(404, "No such user");
  return API.json(user);
});

api.post("/users", async (ctx) => {
  const body = (await ctx.json()) as { name?: unknown; age?: unknown };
  if (typeof body.name !== "string" || !body.name.trim()) {
    throw new HttpError(400, "name is required");
  }
  const age = typeof body.age === "number" ? body.age : undefined;
  const user = await db.users.insert({ name: body.name.trim(), age });
  return API.json(user, { status: 201 });
});

Bun.serve({ port: 4000, fetch: (req) => api.handle(req, {}) });
```

Run it, then `curl localhost:4000/api/users/1`.

## Databases

One ORM, five embedded drivers. Same schema, same calls (`insert`,
`insertMany`, `findById`, `findMany`, `updateById`, `deleteById`, `count`,
`search`, `transaction`, relations, migrations) on every driver.
Switching is a config change; `migrateDatabase` copies data across drivers.

| Driver | Config | Mode | Notes |
|--------|--------|------|-------|
| SQLite (default) | `{ path }` | sync | `bun:sqlite`, WAL, FTS5 search, multi-process safe |
| PGlite | `{ driver: "pglite", dataDir }` | async | Embedded Postgres (WASM); omit `dataDir` = in-memory; slow first open |
| Turso (libSQL) | `{ driver: "turso", path }` | async | Embedded file by default; remote URL optional |
| DuckDB | `{ driver: "duckdb", path }` | async | Analytics engine; defaults to `:memory:` |
| SurrealDB | `{ driver: "surrealdb", url }` | async | `mem://` default (not persistent) or `rocksdb://path` |

Per-driver limits: [docs/adapters.md](docs/adapters.md) ·
[docs/db-comparison.md](docs/db-comparison.md)

## Benchmarks

`GET /json` head-to-head, 100,000 requests at 100 concurrent connections
(CI runner; laptop numbers below). Two Yatta lanes only: **Yatta**
(app API) and **Yatta Native** (the merged best lane — dynamic JS
handler, safe auto-promotion of declared-cacheable routes, and
explicit zero-JS routes in one server; no separate Fast/Auto modes).
Full method and results: [BENCHMARKS.md](BENCHMARKS.md).

<!-- BENCHMARKS:START -->
| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      36,626 |     1.00x |    12% | 2.65ms | 4.74ms | 5.27ms |
| Yatta Native |      52,868 |     1.44x |    13% | 1.89ms | 2.38ms | 3.12ms |
| Raw Bun   |      41,364 |     1.13x |    16% | 2.15ms | 4.79ms | 5.11ms |
| Hono      |      34,049 |     0.93x |     7% | 2.69ms | 4.75ms | 5.40ms |
| Elysia    |      44,137 |     1.21x |    23% | 1.98ms | 4.72ms | 5.12ms |
| Express   |      30,682 |     0.84x |    19% | 2.31ms | 5.58ms | 6.60ms |
| Fastify   |      51,148 |     1.40x |    17% | 1.72ms | 4.33ms | 5.28ms |
| Koa       |      33,403 |     0.91x |    15% | 2.18ms | 5.50ms | 6.52ms |
<!-- BENCHMARKS:END -->

DB benchmark (2026-12-11, shared VM under load — compare ordering, not
absolute values; full table in [docs/db-comparison.md](docs/db-comparison.md)):
SQLite fastest at nearly everything and the zero-cost default; Turso
closest; PGlite gives real Postgres semantics embedded; DuckDB suits
analytics; SurrealDB gives a document/graph model.

## Architecture

- **`src/`** — engines: api, db, auth, jobs, cache, storage, mail, realtime, observe
- **`core_runtime/`** — hardware-aware worker runtime and cluster mode (`SO_REUSEPORT`, shared SQLite WAL)
- **`bin/yatta.js`** — the `yatta` CLI: `new`, `doctor`, `migrate`, `db:backup`/`db:restore`, `deploy`

| Command | What |
|---------|------|
| `bun run dev` | Watch mode |
| `bun run start` | Production server |
| `bun run cluster` | Multi-process |
| `bun test` | Full suite |
| `bun run check` | Typecheck + tests |

Environment (validated at boot): `PORT` (4000), `NODE_ENV`,
`STORAGE_SECRET` (required in production), `DATABASE_URL`
(`Database/app.db`). Health: `/healthz` liveness, `/readyz` readiness.
Deploy: `yatta deploy` (Docker, Railway, Northflank, Render) or
`docker build -t yatta .`

## Honest limits

- Bun only (>= 1.5.0) — no Node.js runtime support.
- No PostgreSQL server adapter and no ScyllaDB; embedded drivers only.
- DuckDB cascade deletes are not atomic; SurrealDB has no foreign keys;
  PGlite is single-connection with a slow first open.
- Bare-route medians sit inside run-to-run spread on shared runners —
  read the Spread column in [BENCHMARKS.md](BENCHMARKS.md) before ranking
  anyone. On Dominic's 2-core laptop (2026-12-29, separate load client):
  Raw Bun 29,741, Elysia 29,631 — the native lanes lead, the gap over
  Raw Bun/Elysia is still inside spread. Yatta's win is the full system
  (DB, auth, jobs, realtime) in one package.
- 1.1.0 (native lane, protocol cut) is in the repo, not yet on npm —
  npm still serves 1.0.6 until Dominic publishes.

## Documentation

- Website: [yatta.js.org](https://yatta.js.org)
- API Reference: [Yatta JS Reference API](https://yatta-js-reference-api-docs.octri.dev) — generated SDKs, MCP server and monitoring by [Octri](https://octri.dev)
- DB drivers: [docs/adapters.md](docs/adapters.md) · [docs/db-comparison.md](docs/db-comparison.md)
- Protocols: [docs/protocols-1.0.5.md](docs/protocols-1.0.5.md)
- Native (Zig + Drak + BEAT): [docs/native.md](docs/native.md)
- Reliability: [docs/reliability.md](docs/reliability.md)
- Benchmarks: [BENCHMARKS.md](BENCHMARKS.md)
- Changelog: [CHANGELOG.md](CHANGELOG.md)

## Community & Support

- [GitHub Issues](https://github.com/psrockstar098/yatta.js/issues) — best for bugs and errors
- [yatta.js.org](https://yatta.js.org) — best for guides and reference
- Tips: [ko-fi.com/yattajs](https://ko-fi.com/yattajs)

## Contributing

```bash
bun install
bun run check
```

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Security

Found a vulnerability? Do **not** open a public issue — report it
privately through GitHub Security Advisories on this repo.

## SAST Tools

[PVS-Studio](https://pvs-studio.com/en/pvs-studio/?utm_source=website&utm_medium=github&utm_campaign=open_source) - static code analyzer for Enterprise (C, C++, C#, Go, and Java) and Web (JS and TS) development.

## License

MIT
