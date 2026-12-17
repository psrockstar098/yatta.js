# Changelog

All notable changes to Yatta JS are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - Unreleased

> Not yet published to npm. The latest published release is 1.0.6; this entry
> covers everything since 1.0.6. The date is filled in when 1.1.0 is published
> (see [docs/RELEASING.md](docs/RELEASING.md)).

### Added

- **Multi-database ORM.** One ORM over five embedded drivers — SQLite
  (default, sync), PGlite, Turso (libSQL), DuckDB, and SurrealDB (async) —
  behind a pluggable `DatabaseAdapter` interface. Same schema and calls
  (`insert`, `insertMany`, `findMany`, `updateById`, `deleteById`, `count`,
  `search`, `transaction`, relations, migrations) on every driver; switching
  is a config change (`driver: "pglite" | "turso" | "duckdb" | "surrealdb"`).
  `YattaDB`/`Table`/`QueryBuilder` are generic over the execution mode, so
  SQLite callers keep sync types and async callers are forced by TypeScript
  to `await`. See [docs/adapters.md](docs/adapters.md) and
  [docs/db-comparison.md](docs/db-comparison.md).
- **Cross-adapter data migration.** `migrateDatabase(source, target, schema)`
  (from `yatta.js/db`) copies every table between drivers through the public
  ORM API — FK dependency order, one transaction per table, per-table
  verification, empty-target guard with `--force` wipe + undo restore, and
  same-location/cross-driver refusal guards. CLI form:
  `bun scripts/db-migrate.ts --from sqlite:./app.db --to pglite:./pgdata`.
  See [docs/db-migration.md](docs/db-migration.md).
- **BEAT integration** (`yatta.js/beat`). `createBeat()` uses a
  [BEAT](https://github.com/psrockstar098/BEAT) server as the shared layer
  between Yatta instances: shared L2 cache (`BeatL2CacheStore`), cluster
  event bus (`BeatClusterTransport`), and shared rate limiting on atomic
  counters (`BeatRateLimiter`). The `beat-js` client is an **optional peer
  dependency**, loaded dynamically — Yatta installs and runs without it, and a
  connected client can be injected instead. See
  [docs/beat.md](docs/beat.md) for limits (at-most-once pub/sub, 1 MiB
  values, no SCAN so `clear()` removes only own keys).
- **Reference API + Octri docs.** `examples/reference-api` (health, auth,
  per-user notes CRUD on embedded SQLite, jobs-backed export) with a
  published OpenAPI 3.1 spec, kept in sync with the router by a parity test.
  Generated SDKs, MCP server, and monitoring are available through the
  [Yatta JS Reference API on Octri](https://yatta-js-reference-api-docs.octri.dev).

### Changed

- `insertMany` batches on all five drivers (multi-row `VALUES` chunks under
  bind-param limits; one bound-array insert per chunk on SurrealDB), and the
  identity sync after explicit-id inserts is batched to one sync per table.
- Turso, DuckDB, and SurrealDB native drivers are lazy-loaded, so standalone
  binaries and SQLite-only apps boot without them.
- SSE broadcast frames are built once per broadcast instead of per client.
- README rewritten lean, with the five-driver table and honest limits;
  adapter and migration docs rewritten for the five live adapters.
- `typescript` is now an **optional** peer dependency (still `^7`): Bun runs
  the shipped TypeScript directly, so consumers are no longer forced to
  install TypeScript 7 to install Yatta. Install it if you typecheck.

### Fixed

- **Rate-limit concurrency:** the general and auth rate limiters serialize
  judge/record per bucket key. Previously a 50-request concurrent burst on a
  fresh bucket was admitted in full (limit 5), and 50 concurrent login
  failures never engaged lockout.
- **Token race:** `MemoryAuthStore.consumeToken` find+delete is now one
  synchronous step, closing magic-link / reset / verify replay races.
- **`deleteMany` race:** storage `deleteMany` dedupes keys so duplicate
  deletes no longer race each other.
- **Realtime broadcast:** subscribers implementing only `send()` (no
  `writeBytes()`) are no longer silently dropped by broadcast; one throwing
  subscriber no longer starves the rest.
- **Database correctness across drivers:** `in`/`notIn` null semantics pinned
  identically on all five drivers (see Breaking); nullable cursor pagination
  walks every row exactly once in both directions; explicit-id inserts
  advance the sequence; search applies `where` before `limit`; Turso
  transactions are isolated per async context behind a FIFO gate; migration
  `up` functions returning a promise are awaited on async drivers and fail
  loudly on SQLite instead of reporting applied; a failed `createDatabase`
  init retries instead of resolving a dead proxy.
- **Jobs:** terminal job states are terminal — a finished job can no longer
  transition back.
- Concurrent `ctx.json()` calls share one body read; cluster shutdown grace
  (45s) now exceeds the main hard stop and workers are capped at 256.

### Security

- **Pre-hijacking:** first verification via magic link or email-verify now
  revokes any pre-existing password and sessions on the account (same as
  OAuth already did). See Breaking — this is a behavior change.
- Refresh-token grace window closes when the client cannot be positively
  identified; refresh checks session expiry; `completeMfa` checks lockout
  before spending the ticket.
- WebDAV requires a session by default; MCP is off by default
  (`MCP_ENABLED=1` to enable); realtime checks origin; WebSocket authorize
  fails closed.
- Rate limiting keys on the peer address — `X-Forwarded-For` is only honored
  with `trustProxy` — and buckets by route pattern. `::ffff:` IPv4-mapped
  addresses fold into the IPv4 bucket.
- Chunked upload size cap; storage symlink containment; signed-URL v2 uses a
  length-prefixed payload; JWT secret length floor, safe-integer `sub`, and
  `exp == now` is rejected; `apiKeys.list` strips `keyHash`.

### Breaking / migration notes

- **Magic-link / email-verify revokes pre-existing credentials.** If an
  account was created with a password (or has live sessions) and then
  verifies for the first time through a magic link or email verification,
  that password and those sessions are revoked. This closes an account
  pre-hijacking hole; affected users sign in again and set a new password.
- **`in` / `notIn` with `null`:** `where: { col: { in: [1, null] } }` now
  compiles to `IN (…) OR IS NULL`, and `notIn: [1, null]` to
  `NOT IN (…) AND IS NOT NULL`, identically on all five drivers. Queries that
  relied on SQL's default null-dropping `IN` behavior will return the null
  rows they asked for.
- **Defaults tightened:** WebDAV now requires a session and MCP is off
  unless `MCP_ENABLED=1`. Rate limiting ignores `X-Forwarded-For` unless
  `trustProxy` is set — behind a proxy without it, all clients share the
  proxy's bucket. Invalid/empty `where` operators and empty-where `upsert`
  now throw instead of being silently accepted.
- **`beat-js` is not on npm yet.** The BEAT integration's optional peer
  cannot be installed from the registry; install it from the BEAT repo
  (`bun add ./path/to/BEAT/sdk/js`) or inject a connected client via
  `createBeat({ client })`. Everything else in Yatta works without it.
- **Async drivers return promises.** SQLite stays fully sync and unchanged.
  With `driver: "pglite" | "turso" | "duckdb" | "surrealdb"`,
  `createDatabase` and every table/query call return a `Promise` — `await`
  them. TypeScript enforces this via the mode generic.
- Requires Bun >= 1.4.0 (unchanged from 1.0.6).

## [1.0.6] - 2026-11

Last release published to npm before 1.1.0. See the git history
(`perf(1.0.6)`, `fix(1.0.6)` commits) for its contents; this changelog starts
with 1.1.0.
