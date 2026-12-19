# Optional DB drivers — decision prep

Status: **awaiting Dominic's call.** Nothing here is implemented; this is the
measured cost and the options, so the decision is one word.

## Measured cost today (2026-12-19, this repo's node_modules)

All four non-SQLite drivers are hard `dependencies`, so every install pays:

| Package | Installed size | Loaded when |
|---|---:|---|
| `@duckdb/node-api` (+ bindings) | 95 MB | Lazily, computed-specifier import (`adapters/duckdb.ts`) |
| `@surrealdb/node` (+ native) | 52 MB | Lazily, computed-specifier import (`adapters/surrealdb.ts`) |
| `@electric-sql/pglite` | 27 MB | **Statically** — `adapters/pglite.ts` imports it at top level, and `adapter.ts` imports every adapter, so importing `yatta.js/db` loads PGlite even for SQLite-only apps |
| `@libsql/client` (+ bindings) | 20 MB | Lazily, computed-specifier require (`adapters/turso.ts`) |
| `surrealdb` (pure JS) | 1.6 MB | Statically in `adapters/surrealdb.ts` |

Total driver weight: **~196 MB** of a ~210 MB install. A SQLite-only user
(the default, and the README's headline) downloads all of it.

Runtime loading is mostly already lazy — the native bindings do not load
until that driver is opened. The exception is PGlite's static import.
The remaining cost is install size, install time, and supply-chain surface
(four native/WASM dependency trees to audit and keep patched).

## Options

### A. Optional peer dependencies (recommended)

Move `@duckdb/node-api`, `@electric-sql/pglite`, `@libsql/client`,
`@surrealdb/node`, and `surrealdb` to `peerDependencies` +
`peerDependenciesMeta.optional`, same pattern already used for `beat-js`
and `typescript`. Users install only the driver they open:

```bash
bun add yatta.js            # SQLite only, ~15 MB total
bun add @electric-sql/pglite  # only if driver: "pglite"
```

Work needed:
1. `package.json` move + version ranges kept as peer ranges.
2. Make PGlite lazy like the others (computed-specifier import in
   `adapters/pglite.ts`); type-only imports stay.
3. Friendly error when a driver is opened without its package:
   `driver "duckdb" needs @duckdb/node-api — bun add @duckdb/node-api`.
   Today a missing package would surface as a raw module-not-found.
4. CI: driver test jobs install their peer explicitly; add one
   omit-optional job that imports `yatta.js/db`, opens SQLite, and runs
   a query with none of the four installed — that is the regression gate.
5. Docs: adapters.md install lines per driver; CHANGELOG breaking note.

Breaking surface: anyone using a non-SQLite driver who relied on it being
bundled must add one `bun add`. That is a major-version-note change, best
landed before 1.1.0 publishes rather than after. SQLite-only users: no
change except a much smaller install.

### B. Keep hard dependencies

Zero breakage, "batteries included" stays literally true, every driver
works out of the box. Cost: ~196 MB install forever, slower CI installs,
four native trees in every user's audit surface, and standalone-binary
builds must exclude four packages they never use.

### C. Split driver packages (`@yatta/db-duckdb`, …)

Cleanest long-term, most work: separate publish pipeline, version sync,
adapter registration API. Not worth it at current download counts;
revisit if a driver gets its own user base.

## Recommendation

**A, before publishing 1.1.0.** The lazy-loading work is already done for
three of four drivers, the peer pattern already exists in this package,
and the breaking surface only grows once 1.1.0 is on npm. If the call is
B, delete this file and the install size is a deliberate trade, documented
in the README honest-limits section.
