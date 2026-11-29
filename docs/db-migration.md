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
below. Flags also accept `--flag=value` form. Exit code is 0 on a verified copy, 1 on any failure.

## What it guarantees

- **Table by table, in dependency order.** Tables are copied after
  every table their foreign keys reference, so foreign keys resolve on
  insert. A foreign-key cycle cannot be ordered and fails loudly
  naming the tables in the cycle.
- **Self-referencing tables are ordered parents-first.** A table whose
  foreign key points at itself (e.g. `employees.managerId` →
  `employees.id`) is buffered and topologically sorted by that key, so
  a child whose pk sorts before its parent's still inserts after the
  parent. A 2+-row cycle (A → B → A) cannot be ordered in any way and
  fails loudly naming the table. All other tables keep streaming.
- **One transaction per table.** A failed table rolls back whole
  instead of leaving half-copied data. Async targets stream batches
  inside the transaction; a sync target (SQLite) buffers one whole
  table in memory first (it cannot await source reads inside a sync
  callback) and writes it in one sync transaction, chunked by
  `batchSize` so the reported batch counts match the async path. Same atomicity per
  table, different memory profile — keep the source quiet while a
  migration runs, or a concurrent write can fail the count check.
- **Verification per table.** After copying, the target count must
  equal the source count, and the first 10 rows are compared field by
  field — as a multiset, ordered by every column, so a pk-less table
  (or any tied `ORDER BY`) cannot fail spuriously on row order or on
  the two sides returning different subsets. Any mismatch fails loudly with the numbers (and the differing
  row for the sample check). Counts and sample comparison treat NULL
  and absent as the same value, and normalize BigInt/Date spellings,
  so a difference that survives is a real difference in the data.
- **A throwing `onProgress` is a warning, not a failure.** Progress
  callbacks fire inside the copy transaction on async targets and
  after commit on sync targets; a callback that throws is recorded in
  the report's `warnings` and the copy still succeeds, so a listener
  can never break a table's atomicity.
- **The source is never written to.** Reads only. (Opening it with
  the schema may sync missing tables/indexes, the same as opening it
  in the app.)
- **Rows arrive as they were.** Explicit ids, `createdAt` timestamps,
  unicode, JSON columns, booleans, reals, enums and nullable columns
  all round-trip through the ORM. The full-text index comes along too:
  `Table.insert` maintains it per row, so search works on the target
  immediately. `findMany` returns only the schema's columns on every
  driver — no driver-internal column (such as PGlite's generated
  `__yatta_tsv` search column) leaks into a returned row — and explicit
  nulls in nullable columns read back as null, so rows pass through the
  copy untouched.

## The id sequence follows the copy

After copying rows with explicit ids 40–42, the next auto-generated id
is 43 on every driver — PGlite, DuckDB and SurrealDB included, verified
per driver in `src/test/db.migrate.test.ts`. `Table.insert` with an
explicit id advances the target's id sequence past `MAX(id)` (Postgres
and DuckDB `setval`, SurrealDB `DEFINE SEQUENCE OVERWRITE`), so new rows
inserted without an id continue past the copied rows instead of
colliding with them. SQLite and Turso always did this natively. No
manual sequence step is needed after a migration.

The same holds for a primary-key change: `Table.update` /
`updateById` (and the session `update` / upsert paths) moving a pk
advances the sequence past the new pk on PGlite and DuckDB, so
auto-inserts past the moved pk never collide with it. A pk-unchanged
update, a non-pk update, and an update matching 0 rows leave the
sequence alone. SurrealDB refuses pk changes outright (a record id is
immutable), so the gap cannot occur there; SQLite and Turso follow a
pk move natively. One honest limit: sequences are non-transactional —
a pk move inside a transaction that then rolls back leaves the
sequence advanced (rows roll back, the sequence does not), so the next
auto id after the rollback is past the moved pk, never below a
committed id. That only leaves a gap, never a collision.

## SurrealDB nulls

SurrealDB stores a nullable field's null as NONE (the field absent),
and the ORM translates both ways: an explicit `null` for a nullable
column is written as `none` and reads back as `null`, with the key
present on the row. One wrinkle: on CREATE, SurrealDB applies a
field's DEFAULT whenever the value is NONE, so an explicit null on a
defaulted column (`col.json()`, `col.boolean()`, any `.default()`)
would come back as the default — the insert repairs exactly those
fields with one UPDATE setting them to `none`. Omitting the field
still yields the default. A null in a non-nullable column is corrupt source
data and fails loudly on write instead of being silently dropped.

## The target must be empty

A non-empty target is refused, naming each table and its row count.
Pass `force: true` (CLI `--force`) to wipe the target tables first —
with the wipe logged per table in the report. Force never merges: the target
ends up an exact copy of the source.

The wipe runs as a separate pre-flight pass, children-first (tables are
wiped in reverse dependency order), before any copying starts — never
inside a table's copy transaction. Children first means no foreign key
can fire while wiping: a RESTRICT parent deletes cleanly once its
children are gone, and a CASCADE child is already empty when its parent
is wiped, so no cascade fires. On native drivers the whole pass runs in
a single transaction (an all-or-nothing wipe); on drivers whose delete
cannot run inside a transaction (DuckDB, whose referential actions are
emulated in `session.delete()`) each table is deleted outside any
transaction, exactly as a direct session delete runs.

A partial run (`tables: [...]`) refuses rather than destroying data it
was not asked to copy: if a selected parent table has CASCADE or SET
NULL children outside the run, force is refused outright — wiping the
parent would delete or null out rows that are never copied. Copy the
child in the same run, or migrate without force. (A RESTRICT child
outside the run needs no refusal: it blocks the wipe loudly instead of
losing data.)

A failed force run restores the target's pre-existing rows from an undo
buffer: before wiping, the migrator reads the target's rows (at most
10,000 in total — a force run holding more is refused rather than
wiping unrestorably) and, if any later step fails, clears the current
rows children-first and re-inserts the buffered rows parents-first with
explicit ids. The target ends up as it was before the run. Honest
limits: restore is itself non-atomic — one transaction per table, so a
failure mid-restore leaves a partial restore, reported loudly in the
thrown error; the id sequence is restored only approximately (the
MAX-based sync leaves no collisions, but gaps are possible); and the
closure check covers schema tables only — a table outside the schema
that cascade-references a wiped table is not visible to the migrator.

An empty `tables` list is refused, not a silent success: `tables: []`
(and CLI `--tables ""`) throws instead of reporting `ok: true` for a
run that copied nothing. Omit `tables` to copy every table.

## Vectors are refused, never silently dropped

Vectors live in side tables (`_yatta_vector_collections`) the portable
ORM cannot see, so a source holding vector collections is refused
outright, before anything is copied. The same check runs on the
target: a force wipe does not remove vector collections, so a target
holding them could never end up an exact copy of the source, and it is
refused outright too — force or not. The migrator copies portable
tables only. Move vectors separately with the vectors module, or
migrate a database with no vector collections.

## What it does not do

- It does not move backup files between drivers — backups restore only
  into the same driver (see `docs/adapters.md`). This tool is the
  cross-driver path.
- It does not change the schema: both sides open with the same schema,
  and the copy assumes the tables already exist on the target (opening
  the target with the schema creates them).
- It does not copy a database onto itself: passing the same database
  as source and target is refused — and so is passing two handles on
  the same persistent location (same file / dataDir / URL, however it
  is spelled: relative vs absolute, `file:./x` vs `file:x`), whatever
  the drivers are. sqlite and turso resolve the same file to the same
  path (both are libSQL/SQLite files), so a sqlite→turso pair on one
  file is the same store and is refused too — different drivers are
  not different stores. Registry keys normalize spellings to the same
  location, `migrateDatabase` compares the adapters' resolved paths,
  and the CLI refuses a same-location pair before opening anything. Two
  in-memory databases (`:memory:` / `mem://`) are distinct per
  connection and are never refused as the same location.
- An empty `tables` list (`tables: []`, CLI `--tables ""`) is refused
  instead of reporting a silent no-op success.
- ScyllaDB has no adapter and is outside the portable API, so it
  cannot be a migration source or target.
