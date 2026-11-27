# Swapping databases — with the data

Switching the driver (`createAdapter("pglite")` instead of
`createAdapter("sqlite")`, see `docs/adapters.md`) points the app at a
different, empty database. It does not move the rows. `migrateDatabase`
is the tool that does: it copies every table from a source database to a
target database through the public portable ORM API only — no SQL, no
driver-specific code — and verifies the copy per table.

```ts
import { createDatabase, migrateDatabase } from "yatta.js/db";
import { schema } from "./my-schema";

const source = createDatabase({ path: "Database/app.db", schema });
const target = await createDatabase({ driver: "pglite", dataDir: "./pgdata", schema });

const report = await migrateDatabase(source, target, schema);
// report.ok === true, report.tables[] holds per-table counts.
```

Or from the command line (same tool, `scripts/db-migrate.ts`):

```sh
bun scripts/db-migrate.ts --from sqlite:./app.db --to pglite:./pgdata --schema ./my-schema.ts
```

Each side is `driver:location`: `sqlite:<path>`, `pglite:<dataDir>`,
`turso:<url>` (usually `file:./app.db`), `duckdb:<path>`,
`surrealdb:<url>` (usually `mem://`). The schema file is a TypeScript
module exporting `schema`; without `--schema` the script uses a demo
users+posts schema. `--tables users,posts` copies only those tables,
`--batch <n>` sets the batch size (default 500), `--force` is covered
below. Exit code is 0 on a verified copy, 1 on any failure.

## What it guarantees

- **Table by table, in dependency order.** Tables are copied after
  every table their foreign keys reference, so foreign keys resolve on
  insert. A foreign-key cycle cannot be ordered and fails loudly
  naming the tables in the cycle.
- **One transaction per table.** A failed table rolls back whole
  instead of leaving half-copied data. Async targets stream batches
  inside the transaction; a sync target (SQLite) buffers one whole
  table in memory first (it cannot await source reads inside a sync
  callback) and writes it in one sync transaction. Same atomicity per
  table, different memory profile — keep the source quiet while a
  migration runs, or a concurrent write can fail the count check.
- **Verification per table.** After copying, the target count must
  equal the source count, and the first 10 rows are compared field by
  field. Any mismatch fails loudly with the numbers (and the differing
  row for the sample check). Counts and sample comparison treat NULL
  and absent as the same value, and normalize BigInt/Date spellings,
  so a difference that survives is a real difference in the data.
- **The source is never written to.** Reads only. (Opening it with
  the schema may sync missing tables/indexes, the same as opening it
  in the app.)
- **Rows arrive as they were.** Explicit ids, `createdAt` timestamps,
  unicode, JSON columns, booleans, reals, enums and nullable columns
  all round-trip through the ORM. The full-text index comes along too:
  `Table.insert` maintains it per row, so search works on the target
  immediately. Rows are projected to the schema's columns on read and
  write — a driver may hand back internal columns (PGlite's generated
  `__yatta_tsv` search column leaks into `findMany` results) that the
  other side never has and that would fail an insert as "no such
  column".

## The target must be empty

A non-empty target is refused, naming each table and its row count.
Pass `force: true` (CLI `--force`) to wipe the target tables first —
children first, so foreign keys never complain on delete — with the
wipe logged per table in the report. Force never merges: the target
ends up an exact copy of the source.

## Vectors are refused, never silently dropped

Vectors live in side tables (`_yatta_vector_collections`) the portable
ORM cannot see, so a source holding vector collections is refused
outright, before anything is copied. The migrator copies portable
tables only. Move vectors separately with the vectors module, or
migrate a database with no vector collections.

## The id sequence does not follow the copy (PGlite, DuckDB, SurrealDB)

Verified live: after copying rows with explicit ids 40–42, the next
auto-generated id was 1 on PGlite, DuckDB and SurrealDB, while SQLite
and Turso continued at 43. `Table.insert` with an explicit id bypasses
the session's identity sync on those drivers, and the migrator has no
portable way to advance a sequence — so the report warns loudly per
affected table. New rows inserted without an id will take the low ids
first and will collide with copied ids once the sequence reaches them.
Before inserting new rows, advance the target's id sequence past
`MAX(id)` with the driver's own tooling. SQLite and Turso need no
warning: their sequences follow explicit inserts.

## SurrealDB nulls

SurrealDB rejects an explicit JSON `null` for a nullable column
(`Expected none | string but found NULL`): its nullable fields want
NONE, i.e. the field absent. Rows written to a SurrealDB target have
null-valued nullable columns stripped; the field reads back as the same
logical null. A null in a non-nullable column is corrupt source data
and is left in place so the target fails loudly.

## What it does not do

- It does not move backup files between drivers — backups restore only
  into the same driver (see `docs/adapters.md`). This tool is the
  cross-driver path.
- It does not change the schema: both sides open with the same schema,
  and the copy assumes the tables already exist on the target (opening
  the target with the schema creates them).
- It does not copy a database onto itself: passing the same database
  as source and target is refused.
- ScyllaDB has no adapter and is outside the portable API, so it
  cannot be a migration source or target.
