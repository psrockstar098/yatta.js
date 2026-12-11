<p align="center">
  <img src="https://raw.githubusercontent.com/psrockstar098/yatta.js/main/logo.png" alt="Yatta" width="640" />
</p>

# Yatta

**Backend framework for [Bun](https://bun.com) — batteries included.**

Routing, a type-safe ORM over five embedded databases, auth, jobs, cache,
storage, mail, realtime, and observability. No build step: TypeScript runs
directly on Bun's native primitives (`Bun.serve`, `bun:sqlite`, WebSockets,
`Bun.password`).

[![CI](https://github.com/psrockstar098/yatta.js/actions/workflows/ci.yml/badge.svg)](https://github.com/psrockstar098/yatta.js/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/yatta.js)](https://www.npmjs.com/package/yatta.js)
[![Benchmarks](https://img.shields.io/badge/benchmarks-view_results-blue)](./BENCHMARKS.md)

Docs: [yatta.js.org](https://yatta.js.org)

## Install

```bash
bun add yatta.js
```

Requires Bun >= 1.4.0.

## Quickstart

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
  const body = await ctx.json();
  return API.json(db.users.insert(body), { status: 201 });
});

Bun.serve({ port: 4000, fetch: (req) => api.handle(req, {}) });
```

Scaffold a full app instead:

```bash
bunx yatta.js new my-app
cd my-app && bun install && bun run dev
```

## Databases

One ORM, five embedded drivers — install Yatta, pick a driver in config.
No database server, no account. Same schema, same calls
(`insert`, `insertMany`, `findById`, `findMany`, `updateById`, `deleteById`,
`count`, `search`, `transaction`, relations, migrations) on every driver.

| Driver | Config | Mode | Notes |
|--------|--------|------|-------|
| SQLite (default) | `{ path }` | sync | `bun:sqlite`, WAL, FTS5 search, multi-process safe |
| PGlite | `{ driver: "pglite", dataDir }` | async | Embedded Postgres (WASM); omit `dataDir` = in-memory; slow first open |
| Turso (libSQL) | `{ driver: "turso", path }` | async | Embedded file by default; remote URL optional |
| DuckDB | `{ driver: "duckdb", path }` | async | Analytics engine; defaults to `:memory:` |
| SurrealDB | `{ driver: "surrealdb", url }` | async | `mem://` default (not persistent) or `rocksdb://path` |

```ts
const db = await createDatabase({ driver: "pglite", dataDir: "./pgdata", schema });
```

Switching drivers is a config change. Moving data between them:
`migrateDatabase` copies a database across drivers.

Details and per-driver limits: [docs/adapters.md](docs/adapters.md) ·
[docs/db-comparison.md](docs/db-comparison.md)

### DB benchmark (2026-12-11)

Identical workload through the public ORM, searchable `users` table,
file-backed (SurrealDB `mem://`), on a shared VM under heavy parallel load —
absolute numbers are depressed; compare ordering and bulk gains, not the
raw values. Ops/sec, higher is better.

| Op | SQLite | Turso | PGlite | DuckDB | SurrealDB |
|---|---:|---:|---:|---:|---:|
| Open + schema sync | 136 ms | 754 ms | 17,109 ms | 6,080 ms | 1,474 ms |
| Insert ×1,000 | 937 | 36 | 216 | 13 | 65 |
| findById ×2,000 | 17,081 | 9,482 | 357 | 42 | 135 |
| findMany where ×500 | 10,978 | 2,611 | 275 | 42 | 116 |
| updateById ×1,000 | 444 | 28 | 329 | 16 | 85 |
| **insertMany 5,000** | **27,688** | **11,143** | **8,108** | **1,586** | **1,184** |
| Tx insert 1,000 | 9,492 | 1,304 | 450 | 55 | 83 |
| Search ×200 | 93 | 31 | 8 | 4 | 2 |
| deleteById ×1,000 | 193 | 25 | 63 | 18 | 28 |

`insertMany` uses multi-row batching on every driver (2026-12-11):
bulk throughput vs the previous per-row loop, same workload —
SQLite 7,320 → 27,688 · Turso 2,043 → 11,143 · PGlite 1,141 → 8,108 ·
DuckDB 136 → 1,586 · SurrealDB 428 → 1,184 rows/sec.

SQLite is fastest at nearly everything and the zero-cost default.
Turso is closest. PGlite gives real Postgres semantics embedded.
DuckDB suits analytics, not row-at-a-time writes. SurrealDB gives a
document/graph model. Full method and history:
[docs/db-comparison.md](docs/db-comparison.md).

## HTTP benchmark

<!-- BENCHMARKS:START -->
| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      70,685 |     1.00x |    18% | 1.44ms | 2.58ms | 3.20ms |
| Raw Bun   |      67,132 |     0.95x |    15% | 1.40ms | 2.81ms | 3.93ms |
| Hono      |      67,501 |     0.95x |    11% | 1.36ms | 2.66ms | 3.07ms |
| Elysia    |      69,466 |     0.98x |    11% | 1.43ms | 2.53ms | 3.33ms |
| Express   |      26,622 |     0.38x |     2% | 3.41ms | 6.50ms | 10.12ms |
| Fastify   |      37,969 |     0.54x |     7% | 2.35ms | 4.45ms | 5.73ms |
| Koa       |      30,547 |     0.43x |     9% | 3.07ms | 5.92ms | 7.33ms |
<!-- BENCHMARKS:END -->

`GET /json` head-to-head, 20,000 requests at 100 concurrent connections.
Full results: [BENCHMARKS.md](BENCHMARKS.md).

## Features

Each engine is importable on its own (`yatta.js/api`, `yatta.js/db`, …).

| Module | What it does |
|--------|--------------|
| `yatta.js/api` | Router, onion middleware, typed params, schema validation (Zod/Valibot/ArkType), CORS, cookies, streaming, typed client |
| `yatta.js/db` | ORM over SQLite / PGlite / Turso / DuckDB / SurrealDB — relations, transactions, search, migrations, cross-driver copy, backup/restore |
| `yatta.js/auth` | Argon2id, rotating JWTs, sessions, TOTP 2FA, WebAuthn passkeys, API keys, RBAC |
| `yatta.js/jobs` | Job queue, worker pools, cron, event bus, leases, DLQ, backoff |
| `yatta.js/cache` | L1 LRU + SQLite L2, singleflight, stale-while-revalidate, tag invalidation |
| `yatta.js/storage` | Local + S3 drivers, range streaming, HMAC signed URLs |
| `yatta.js/mail` | SMTP / Resend / Postmark / SendGrid / SES / Gmail, templates, unsubscribe |
| `yatta.js/realtime` | SSE + WebSocket, topic pub/sub, backpressure |
| `yatta.js/observe` | Tracing, metrics, logs, issue grouping, SLOs, dashboard at `/_yatta` |
| `yatta.js/runtime` | Hardware-aware worker runtime — CPU work off the I/O loop |

Wire protocols mount before your routes: gRPC-Web (`/grpc-web`), WebDAV
(`/dav`, session required by default), DNS-over-HTTPS (`/dns-query`),
WebFinger, OAuth 2.0 + OIDC (`/oauth/*`), MCP (`/mcp`, off by default —
set `MCP_ENABLED=1`). Details: [docs/protocols-1.0.5.md](docs/protocols-1.0.5.md).

## Run it

| Command | What |
|---------|------|
| `bun run dev` | Watch mode |
| `bun run start` | Production server |
| `bun run cluster` | Multi-process (`SO_REUSEPORT`, shared SQLite WAL) |
| `bun test` | Full suite |
| `bun run check` | Typecheck + tests |

Environment (validated at boot): `PORT` (4000), `NODE_ENV`,
`STORAGE_SECRET` (required in production), `DATABASE_URL`
(`Database/app.db`). Health: `/healthz` liveness, `/readyz` readiness.

Deploy: `yatta deploy` (Docker, Railway, Northflank, Render) or plain
`docker build -t yatta .`

## CLI

| Command | What |
|---------|------|
| `yatta new <dir>` | Scaffold an app |
| `yatta doctor` | Diagnose project health |
| `yatta migrate` / `migrate:make` / `migrate:status` | Migrations |
| `yatta db:backup` / `db:restore <file>` | Backup / restore |
| `yatta deploy` | One-command deploy |

## Docs

- Website: [yatta.js.org](https://yatta.js.org)
- DB drivers: [docs/adapters.md](docs/adapters.md) ·
  [docs/db-comparison.md](docs/db-comparison.md)
- Protocols: [docs/protocols-1.0.5.md](docs/protocols-1.0.5.md)
- Benchmarks: [BENCHMARKS.md](BENCHMARKS.md)

## Contributing

```bash
bun install
bun run check
```

## Support

Yatta is free and open source. Tips: [ko-fi.com/yattajs](https://ko-fi.com/yattajs)

## License

MIT
