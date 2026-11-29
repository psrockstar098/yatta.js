// Cross-adapter data migration — move a database's rows from one driver to
// another through the PUBLIC portable ORM API only.
//
//   import { migrateDatabase } from "yatta.js/db";
//   await migrateDatabase(sourceDb, targetDb, schema);
//
// Same schema on both sides; the caller opens both databases first with
// `createDatabase` (the target must already exist with the schema synced —
// opening it with the schema does that). The migrator never touches the
// source's data, never issues SQL, and never knows a driver or a file:
// every read and write goes through `Table` (`count`, `findMany`,
// `insert`, `delete`), and every table copy runs inside one transaction
// on the target, so a failed table rolls back instead of leaving
// half-copied data behind.
//
// Honest limits, stated here because they shape what the tool promises:
//
// - The target must be empty. A non-empty target is refused unless
//   `force: true`, and force wipes the target tables first in a separate
//   pre-flight pass, children-first (one transaction on native drivers;
//   outside any transaction on drivers whose delete cannot run inside
//   one, such as DuckDB) — it never merges or overwrites row by row.
//   A failed force run restores the wiped rows from an undo buffer (see
//   below), so the target ends up as it was before the run. A failed
//   table still rolls back its own copy.
// - Undo log (force runs only). Before wiping, the migrator buffers the
//   target's pre-existing rows (at most 10,000 — a force run over that
//   is refused rather than wiping unrestorably) and restores them if a
//   later step fails: current rows cleared children-first, buffered rows
//   re-inserted parents-first with explicit ids through the public
//   insert. Limits, stated honestly: restore is itself non-atomic
//   (one transaction per table, so a failure mid-restore leaves a
//   partial restore, reported loudly in the thrown error); the id
//   sequence is restored only approximately (the MAX-based sync leaves
//   no collisions, but gaps are possible); and the closure check covers
//   schema tables only — a table outside the schema that
//   cascade-references a wiped table is not visible to the migrator.
// - Vectors are NOT copied. They live in side tables the portable ORM
//   cannot see (`_yatta_vector_collections`), so a source that holds
//   vector collections is refused outright — never silently left behind.
// - The id sequence follows the copy on every driver. `Table.insert`
//   with an explicit id advances the session's identity sync (PGlite,
//   DuckDB, SurrealDB), so after copying ids 40–42 the next
//   auto-generated id is 43 — verified per driver in db.migrate.test.ts.
//   SQLite and Turso always did this natively. The sync runs once per
//   table, not once per row: copy inserts carry an internal skip flag
//   and one MAX-based sync runs at the end of the table's transaction
//   (same end state, O(1) statements per table — verified by the
//   statement-count test in db.migrate.test.ts).
// - Rows arrive as they were. `findMany` returns only schema columns
//   (no driver-internal columns leak into rows), and explicit nulls in
//   nullable columns round-trip as null on every driver, so the copy
//   passes rows through untouched — no projection, no null-stripping.
// - A sync target (SQLite) buffers one whole table in memory before its
//   single transaction; an async target streams in batches inside the
//   transaction. Same atomicity per table, different memory profile.

import { YattaError } from "./errors";
import type { DatabaseSchema, TableSchema } from "./schema";
import type { ExecutionMode, RelationalDriverName } from "./adapter";
import type { AsyncTypedDatabase, TypedDatabase } from "./factory";

/** How many rows one batch reads/writes. One transaction per table, batches bound the reads. */
export const DEFAULT_MIGRATE_BATCH_SIZE = 500;
/** How many rows the verification pass compares field by field per table (counts cover the rest). */
export const MIGRATE_SAMPLE_ROWS = 10;
/** Maximum pre-existing target rows a force run buffers for its undo log (see the header comment). Over this, force is refused. */
export const MAX_MIGRATE_UNDO_ROWS = 10_000;
/** The vectors module's registry table: its presence means the source holds vector collections. */
const VECTOR_REGISTRY_TABLE = "_yatta_vector_collections";

export interface MigrationProgressEvent {
  /** `batch` fires per batch written; `table-done` fires after a table verifies. */
  phase: "batch" | "table-done";
  table: string;
  /** Rows copied so far for this table (batch) or total (table-done). */
  copied: number;
  /** Rows the source holds for this table. */
  sourceCount: number;
}

export interface MigrationOptions {
  /** Rows per read/write batch. Default 500. */
  batchSize?: number;
  /** Proceed against a non-empty target: wipe its tables first (logged per table). Default false (refuse). */
  force?: boolean;
  /** Copy only these tables (topological order kept). Default: every table in the schema. */
  tables?: string[];
  /** Called per batch and per verified table. Never awaited by the migrator. */
  onProgress?: (event: MigrationProgressEvent) => void;
}

export interface MigrationTableReport {
  table: string;
  /** Rows the source held. */
  sourceCount: number;
  /** Rows written to the target. */
  copied: number;
  /** Rows the target holds after the copy (verified equal to sourceCount). */
  targetCount: number;
  verified: boolean;
  batches: number;
  warnings: string[];
}

export interface MigrationReport {
  sourceDriver: string;
  targetDriver: string;
  tables: MigrationTableReport[];
  /** Warnings across all tables (force wipes, skipped references). */
  warnings: string[];
  ok: boolean;
}

/** A database proxy as the migrator sees it: tables as properties, plus the YattaDB fields it reads. */
type AnyDb = Record<string, any> & {
  mode?: unknown;
  adapter?: {
    driver?: unknown;
    listTables?: () => unknown;
    path?: unknown;
    capabilities?: { referentialActions?: unknown };
  };
  transaction?: (fn: (tx: AnyDb) => unknown) => unknown;
};

function dbMode(db: AnyDb): ExecutionMode {
  if (db.mode === "sync" || db.mode === "async") return db.mode;
  throw new YattaError(
    "migrateDatabase: could not determine the database mode — pass a database opened with createDatabase.",
  );
}

function dbDriver(db: AnyDb): string {
  const driver = db.adapter?.driver;
  return typeof driver === "string" ? driver : "unknown";
}

/**
 * The adapter's resolved location: absolute file path, data directory,
 * or `":memory:"` / `"mem://"`. Every adapter resolves it the same way
 * (see `DatabaseAdapter.path`), so two spellings of one file compare
 * equal here even when the registry keys were built from raw options.
 */
function dbLocation(db: AnyDb): string | null {
  const p = db.adapter?.path;
  return typeof p === "string" ? p : null;
}

/**
 * In-memory locations are per-connection: two `:memory:` / `mem://`
 * databases are never the same database, so they are never refused
 * as a same-location pair.
 */
function isMemoryLocation(location: string): boolean {
  return location === ":memory:" || location === "mem://" || location.startsWith("mem://");
}

function primaryKeyColumn(tableSchema: TableSchema): string {
  for (const [name, builder] of Object.entries(tableSchema)) {
    if (builder.def.primaryKey) return name;
  }
  return Object.keys(tableSchema)[0] ?? "id";
}

/**
 * Tables in dependency order: a table comes after every table its columns
 * reference, so foreign keys resolve on insert. A reference cycle cannot
 * be copied in any order — it fails loudly naming the tables in the cycle.
 */
export function migrationOrder(schema: DatabaseSchema, only?: string[]): string[] {
  const names = only ?? Object.keys(schema);
  for (const name of names) {
    if (!schema[name]) throw new YattaError(`migrateDatabase: unknown table "${name}" (not in the schema).`);
  }
  const deps = new Map<string, Set<string>>();
  for (const name of names) {
    const d = new Set<string>();
    for (const builder of Object.values(schema[name]!)) {
      const ref = builder.def.references?.table;
      if (ref && ref !== name && names.includes(ref)) d.add(ref);
    }
    deps.set(name, d);
  }
  const out: string[] = [];
  const remaining = new Set(names);
  while (remaining.size > 0) {
    let progressed = false;
    for (const name of [...remaining]) {
      const unmet = [...deps.get(name)!].filter((d) => remaining.has(d));
      if (unmet.length === 0) {
        out.push(name);
        remaining.delete(name);
        progressed = true;
      }
    }
    if (!progressed) {
      throw new YattaError(
        `migrateDatabase: foreign-key cycle between tables ${[...remaining].join(", ")} — copy them by hand, the migrator cannot order a cycle.`,
      );
    }
  }
  return out;
}

/**
 * Canonical form for comparing a source row with its copy: key order,
 * BigInt and Date spellings, and NULL-vs-absent all disappear, so a
 * difference that survives this is a real difference in the data.
 */
export function canonicalRowValue(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Uint8Array) return Buffer.from(value).toString("base64");
  if (Array.isArray(value)) return value.map(canonicalRowValue);
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = canonicalRowValue((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

function rowsEqual(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  // Compare over the UNION of keys: a field SurrealDB stores as NONE
  // comes back absent, while the source holds an explicit null — the
  // same logical value, so a missing key must equal a null-valued one.
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (JSON.stringify(canonicalRowValue(a[key])) !== JSON.stringify(canonicalRowValue(b[key]))) return false;
  }
  return true;
}

/** Columns of `table` that reference `table` itself. */
function selfRefColumns(tableSchema: TableSchema, table: string): string[] {
  const cols: string[] = [];
  for (const [name, builder] of Object.entries(tableSchema)) {
    if (builder.def.references?.table === table) cols.push(name);
  }
  return cols;
}

/**
 * Order rows parents-first by their self-FK (Kahn's algorithm, stable
 * in the input order). A row depends on the row its self-FK points at,
 * when that row is in the set and is not itself — a self-pointing row
 * (managerId == its own id) has no dependency, and a reference to a row
 * outside the set is not a dependency (it fails loudly on insert, as a
 * missing cross-table reference does). A 2+-row cycle cannot be ordered
 * in any way and throws naming the table.
 */
function orderSelfRefRows(
  rows: Record<string, unknown>[],
  pk: string,
  selfCols: string[],
  table: string,
): Record<string, unknown>[] {
  const byPk = new Map<unknown, Record<string, unknown>>();
  for (const row of rows) byPk.set(row[pk], row);
  const indegree = new Map<unknown, number>();
  const children = new Map<unknown, unknown[]>();
  for (const row of rows) {
    const parents = new Set<unknown>();
    for (const col of selfCols) {
      const parent = row[col];
      if (parent !== null && parent !== undefined && parent !== row[pk] && byPk.has(parent)) {
        parents.add(parent);
      }
    }
    indegree.set(row[pk], parents.size);
    for (const parent of parents) {
      const list = children.get(parent) ?? [];
      list.push(row[pk]);
      children.set(parent, list);
    }
  }
  const ready: unknown[] = [];
  for (const row of rows) {
    if (indegree.get(row[pk]) === 0) ready.push(row[pk]);
  }
  const out: Record<string, unknown>[] = [];
  for (let i = 0; i < ready.length; i++) {
    const key = ready[i]!;
    out.push(byPk.get(key)!);
    for (const child of children.get(key) ?? []) {
      const remaining = indegree.get(child)! - 1;
      indegree.set(child, remaining);
      if (remaining === 0) ready.push(child);
    }
  }
  if (out.length !== rows.length) {
    throw new YattaError(
      `migrateDatabase: table "${table}" has a self-referencing foreign-key cycle — rows reference each other, so no insert order can satisfy the foreign key. Copy the rows by hand.`,
    );
  }
  return out;
}

/**
 * Copy one table's rows from `source` to `target`, inside a single
 * transaction on the target. Async targets stream batches inside the
 * transaction; sync targets (SQLite) cannot await source reads inside a
 * sync callback, so the whole table is buffered first and written in
 * one sync transaction. Either way a failed table rolls back whole.
 *
 * Rows pass through untouched: `findMany` returns only schema columns
 * (the ORM strips driver-internal columns such as PGlite's generated
 * `__yatta_tsv` before returning rows) and explicit nulls round-trip as
 * null on every driver, so there is no projection and no null-stripping
 * here — the copy used to need both, and the ORM fixes removed them.
 *
 * A self-referencing table is buffered and ordered parents-first by its
 * self-FK instead of pure pk order, so a child whose pk sorts before its
 * parent's still inserts after the parent. All other tables keep
 * streaming / plain buffering.
 *
 * The wipe is NOT here: it runs in a separate pre-flight pass
 * (children-first, see wipeTargetTables). Wiping inside this
 * transaction used to fail three ways — a RESTRICT parent threw, a
 * CASCADE child outside the run was silently destroyed, and DuckDB's
 * emulated delete cannot run inside a transaction at all.
 *
 * The id sequence is synced once per table, not once per row: inserts
 * carry the internal skip flag and one MAX-based sync runs at the end
 * of this transaction (see syncIdentityOnce) — same end state, O(1)
 * statements per table.
 */
async function copyTable(
  source: AnyDb,
  target: AnyDb,
  table: string,
  tableSchema: TableSchema,
  batchSize: number,
  onProgress?: MigrationOptions["onProgress"],
): Promise<{ copied: number; batches: number }> {
  const pk = primaryKeyColumn(tableSchema);
  const selfCols = selfRefColumns(tableSchema, table);
  const sourceCount = (await source[table].count()) as number;
  let copied = 0;
  let batches = 0;

  const writeRow = async (tx: AnyDb, row: Record<string, unknown>): Promise<void> => {
    await tx[table].insert(row, { skipIdentitySync: true });
  };

  if (dbMode(target) === "sync") {
    let rows = (await source[table].findMany({ orderBy: [{ [pk]: "asc" }] })) as Record<string, unknown>[];
    if (selfCols.length > 0) rows = orderSelfRefRows(rows, pk, selfCols, table);
    const explicitRow = rows.find((r) => r[pk] !== undefined);
    (target.transaction as (fn: (tx: AnyDb) => unknown) => unknown)((tx) => {
      // Chunk the buffered rows inside the single transaction so
      // `batches` and per-batch progress match the batchSize, exactly
      // like the async path — the loop is the batch, one chunk at a time.
      let done = 0;
      for (let i = 0; i < rows.length; i += batchSize) {
        const chunk = rows.slice(i, i + batchSize);
        for (const row of chunk) {
          void (tx[table].insert(row, { skipIdentitySync: true }) as unknown);
        }
        done += chunk.length;
        batches += 1;
        onProgress?.({ phase: "batch", table, copied: done, sourceCount });
      }
      void syncIdentityOnce(tx, table, tableSchema, explicitRow);
    });
    copied = rows.length;
  } else {
    await (target.transaction as (fn: (tx: AnyDb) => Promise<void>) => Promise<void>)(async (tx) => {
      if (selfCols.length > 0) {
        // Self-referencing tables cannot stream in pk order: buffer the
        // table, order parents-first, then write in batches in the tx.
        const all = (await source[table].findMany({
          orderBy: [{ [pk]: "asc" }],
        })) as Record<string, unknown>[];
        const ordered = orderSelfRefRows(all, pk, selfCols, table);
        const explicitRow = ordered.find((r) => r[pk] !== undefined);
        for (let i = 0; i < ordered.length; i += batchSize) {
          const chunk = ordered.slice(i, i + batchSize);
          for (const row of chunk) await writeRow(tx, row);
          copied += chunk.length;
          batches += 1;
          onProgress?.({ phase: "batch", table, copied, sourceCount });
        }
        await syncIdentityOnce(tx, table, tableSchema, explicitRow);
      } else {
        let explicitRow: Record<string, unknown> | undefined;
        let skip = 0;
        for (;;) {
          const rows = (await source[table].findMany({
            orderBy: [{ [pk]: "asc" }],
            take: batchSize,
            skip,
          })) as Record<string, unknown>[];
          if (rows.length === 0) break;
          if (explicitRow === undefined) explicitRow = rows.find((r) => r[pk] !== undefined);
          for (const row of rows) await writeRow(tx, row);
          skip += rows.length;
          copied += rows.length;
          batches += 1;
          onProgress?.({ phase: "batch", table, copied, sourceCount });
        }
        await syncIdentityOnce(tx, table, tableSchema, explicitRow);
      }
    });
  }

  if (copied !== sourceCount) {
    throw new YattaError(
      `migrateDatabase: table "${table}" copied ${copied} rows but the source holds ${sourceCount} — the copy is incomplete.`,
    );
  }
  return { copied, batches };
}

/**
 * One identity sync for a table's copied rows, on the transaction
 * session (`tx.session` is the active transaction session inside a
 * `transaction()` callback). `explicitRow` is any copied row carrying
 * an explicit id — the sync itself reads MAX(id) off the table, so the
 * value only has to be defined, not maximal. No-op when there is no
 * such row, or when the session has no sync hook (SQLite, Turso).
 * Returns the sync's result (a Promise on async targets) so callers
 * await it inside the transaction; sync targets have no hook and get
 * `undefined` back.
 */
function syncIdentityOnce(
  tx: AnyDb,
  table: string,
  tableSchema: TableSchema,
  explicitRow: Record<string, unknown> | undefined,
): unknown {
  if (explicitRow === undefined) return undefined;
  const session = (tx as AnyDb).session as { syncIdentityAfterInsert?: unknown } | undefined;
  const sync = session?.syncIdentityAfterInsert;
  if (typeof sync !== "function") return undefined;
  return (sync as (t: string, s: TableSchema, r: Record<string, unknown>) => unknown).call(session, table, tableSchema, explicitRow);
}

/**
 * Wipe the target's pre-existing rows for `tables` (given in migration
 * order), children-first, in a separate pass BEFORE any copying — never
 * inside a copy transaction. Children first means no foreign key can
 * fire while wiping: a RESTRICT parent deletes cleanly once its
 * children are gone, and a CASCADE child is already empty when its
 * parent is wiped, so no cascade fires.
 *
 * Native drivers run the whole pass in a single transaction (an
 * all-or-nothing wipe). Emulated drivers (DuckDB: the database cannot
 * express referential actions in DDL, so the adapter emulates them in
 * `session.delete()`) must wipe outside a transaction — the emulation
 * cannot run inside one on DuckDB 2.0.1, so each table is deleted in
 * autocommit through the public `Table.delete`, exactly as a direct
 * session delete runs. The trade-off is atomicity: a failure partway
 * through an emulated wipe leaves the earlier tables wiped — which is
 * what the undo log exists to repair.
 */
async function wipeTargetTables(target: AnyDb, tablesInOrder: string[]): Promise<void> {
  const reversed = [...tablesInOrder].reverse();
  if (reversed.length === 0) return;
  if (dbMode(target) === "sync") {
    (target.transaction as (fn: (tx: AnyDb) => unknown) => unknown)((tx) => {
      for (const table of reversed) {
        void (tx[table].delete({ where: {}, allowAll: true }) as unknown);
      }
    });
    return;
  }
  if (target.adapter?.capabilities?.referentialActions === "emulated") {
    for (const table of reversed) {
      await target[table].delete({ where: {}, allowAll: true });
    }
    return;
  }
  await (target.transaction as (fn: (tx: AnyDb) => Promise<void>) => Promise<void>)(async (tx) => {
    for (const table of reversed) {
      await tx[table].delete({ where: {}, allowAll: true });
    }
  });
}

/**
 * Re-insert buffered pre-existing rows for one table, inside one
 * transaction, with the identity sync batched (one sync for the whole
 * table — see syncIdentityOnce). Used by the undo log only.
 */
async function insertBufferedRows(
  target: AnyDb,
  table: string,
  tableSchema: TableSchema,
  rows: Record<string, unknown>[],
): Promise<void> {
  if (rows.length === 0) return;
  const pk = primaryKeyColumn(tableSchema);
  const explicitRow = rows.find((r) => r[pk] !== undefined);
  if (dbMode(target) === "sync") {
    (target.transaction as (fn: (tx: AnyDb) => unknown) => unknown)((tx) => {
      for (const row of rows) {
        void (tx[table].insert(row, { skipIdentitySync: true }) as unknown);
      }
      void syncIdentityOnce(tx, table, tableSchema, explicitRow);
    });
    return;
  }
  await (target.transaction as (fn: (tx: AnyDb) => Promise<void>) => Promise<void>)(async (tx) => {
    for (const row of rows) {
      await tx[table].insert(row, { skipIdentitySync: true });
    }
    await syncIdentityOnce(tx, table, tableSchema, explicitRow);
  });
}

/** Whether two row sets hold the same rows (multiset compare after canonicalization). */
function sameRowMultiset(a: Record<string, unknown>[], b: Record<string, unknown>[]): boolean {
  if (a.length !== b.length) return false;
  const key = (r: Record<string, unknown>): string => JSON.stringify(canonicalRowValue(r));
  const sortedA = a.map(key).sort();
  const sortedB = b.map(key).sort();
  for (let i = 0; i < sortedA.length; i++) {
    if (sortedA[i] !== sortedB[i]) return false;
  }
  return true;
}

interface UndoRestoreReport {
  /** Tables whose pre-existing rows were re-inserted. */
  restored: string[];
  /** Tables whose current rows already matched the buffer (wipe rolled back or never ran) — left alone. */
  intact: string[];
  /** Tables the restore could not bring back, with the reason each. */
  failed: Array<{ table: string; error: string }>;
}

/**
 * Best-effort restore of a force run's buffered pre-existing rows after
 * a failure. Tables whose current rows already match the buffer are
 * left alone (their wipe rolled back, or never ran — re-inserting on
 * top would only duplicate them). The rest are cleared children-first
 * and re-inserted parents-first with explicit ids, one table at a
 * time, so one table's failure does not stop the others. Every outcome
 * is reported — a partial restore must be loud, never silent.
 */
async function restoreUndoBuffer(
  target: AnyDb,
  schema: DatabaseSchema,
  undoBuffer: Array<{ table: string; rows: Record<string, unknown>[] }>,
): Promise<UndoRestoreReport> {
  const restored: string[] = [];
  const intact: string[] = [];
  const failed: Array<{ table: string; error: string }> = [];
  const byTable = new Map(undoBuffer.map((b) => [b.table, b.rows]));
  const order = migrationOrder(schema, undoBuffer.map((b) => b.table));
  // Phase 1: decide per table, then clear the ones that need it,
  // children first. A table whose rows already match needs no clear —
  // and clearing it could only fail (a RESTRICT reference outside the
  // run would block the delete) or destroy rows that are already right.
  const toRestore: string[] = [];
  for (const table of [...order].reverse()) {
    const buffered = byTable.get(table)!;
    try {
      const pk = primaryKeyColumn(schema[table]!);
      const current = (await target[table].findMany({
        orderBy: [{ [pk]: "asc" }],
      })) as Record<string, unknown>[];
      if (sameRowMultiset(current, buffered)) {
        intact.push(table);
      } else {
        toRestore.push(table);
      }
    } catch (err) {
      failed.push({
        table,
        error: `could not read current rows: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }
  const cleared = new Set<string>();
  for (const table of toRestore) {
    try {
      await wipeTargetTables(target, [table]);
      cleared.add(table);
    } catch (err) {
      failed.push({
        table,
        error: `could not clear current rows: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }
  // Phase 2: re-insert the cleared tables' buffered rows, parents
  // first, so foreign keys resolve.
  for (const table of order) {
    if (!cleared.has(table)) continue;
    try {
      await insertBufferedRows(target, table, schema[table]!, byTable.get(table)!);
      restored.push(table);
    } catch (err) {
      failed.push({
        table,
        error: `could not re-insert pre-existing rows: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }
  return { restored, intact, failed };
}

/**
 * Copy every table in `schema` from `source` to `target`, verifying each
 * table afterwards (target count equals source count, plus a field-by-field
 * sample of the first rows). Throws — and copies nothing further — on the
 * first failure, with the numbers in the message.
 *
 * Safety: the source is never written to. The target must be empty unless
 * `force: true`, which wipes the target tables first (logged). A source
 * holding vector collections is refused outright: vectors live in side
 * tables the portable ORM cannot see, so they would be silently left
 * behind, and this tool never silently drops data.
 */
export async function migrateDatabase<S extends DatabaseSchema>(
  source: TypedDatabase<S> | AsyncTypedDatabase<S>,
  target: TypedDatabase<S> | AsyncTypedDatabase<S>,
  schema: S,
  options: MigrationOptions = {},
): Promise<MigrationReport> {
  const src = source as unknown as AnyDb;
  const tgt = target as unknown as AnyDb;
  if (src === tgt) {
    throw new YattaError("migrateDatabase: source and target are the same database — refusing to copy a database onto itself.");
  }
  const sourceDriver = dbDriver(src);
  const targetDriver = dbDriver(tgt);
  // Same persistent location, two handles: object identity cannot see
  // it (forceNew bypasses the registry cache, and spellings differ), so
  // compare the adapters' resolved locations. The driver is NOT part of
  // the comparison: sqlite and turso resolve the same file to the same
  // path (both are libSQL/SQLite files), so a sqlite->turso pair on one
  // file is the same store — a force run onto it used to wipe the
  // source's own rows and report ok=true. Registry keys stay
  // driver-prefixed (two drivers at one path are distinct cache
  // entries), so the registry cannot save this; the location
  // comparison here is the guard. Two in-memory databases are distinct
  // per connection and stay allowed.
  {
    const srcLoc = dbLocation(src);
    const tgtLoc = dbLocation(tgt);
    if (srcLoc !== null && srcLoc === tgtLoc && !isMemoryLocation(srcLoc)) {
      throw new YattaError(
        `migrateDatabase: source and target are the same ${sourceDriver} database at "${srcLoc}" (same location) — refusing to copy a database onto itself. Open a different location for the target.`,
      );
    }
  }
  const batchSize = options.batchSize ?? DEFAULT_MIGRATE_BATCH_SIZE;
  if (!Number.isInteger(batchSize) || batchSize < 1) {
    throw new YattaError(`migrateDatabase: batchSize must be a positive integer, got ${String(batchSize)}.`);
  }
  // An empty table list used to succeed silently (ok=true, 0 tables).
  // That is never what a caller meant — refuse it instead of reporting
  // a copy that copied nothing.
  if (options.tables !== undefined && options.tables.length === 0) {
    throw new YattaError(
      "migrateDatabase: tables: [] names no tables — refusing a silent no-op success. Omit `tables` to copy every table, or name at least one table.",
    );
  }

  const order = migrationOrder(schema, options.tables);
  const warnings: string[] = [];

  // A throwing progress callback is a warning, never a failure: the copy
  // already happened (or sits inside a transaction that must not roll
  // back for a listener's sake). Wrap every invocation — batch events
  // fire inside the copy transaction on async targets and after commit
  // on sync targets, so an unwrapped throw used to break atomicity on
  // sync targets only.
  const progressWarnings: string[] = [];
  const safeProgress: MigrationOptions["onProgress"] = (event) => {
    try {
      options.onProgress?.(event);
    } catch (err) {
      progressWarnings.push(
        `onProgress threw (${event.phase} for "${event.table}"): ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  };

  // Tables the user selected that reference tables they did not select:
  // the copy will fail on the foreign key, loudly — warn up front so the
  // cause is visible before the run starts.
  if (options.tables) {
    for (const name of order) {
      for (const builder of Object.values(schema[name]!)) {
        const ref = builder.def.references?.table;
        if (ref && ref !== name && !order.includes(ref)) {
          warnings.push(
            `Table "${name}" references "${ref}", which is not in this run — the copy will fail on the foreign key unless "${ref}" is copied first.`,
          );
        }
      }
    }
  }

  // Pre-flight 1: vectors. The registry table's presence means the source
  // holds vector collections. This check reads the table list only — it
  // never creates the registry (VectorStore.listCollections would) and
  // never touches the source's data.
  const sourceTables = (await src.adapter?.listTables?.()) as string[] | undefined;
  if (Array.isArray(sourceTables) && sourceTables.includes(VECTOR_REGISTRY_TABLE)) {
    throw new YattaError(
      `migrateDatabase: source database holds vector collections (table "${VECTOR_REGISTRY_TABLE}" is present). ` +
        `The migrator copies portable tables only — vectors live in side tables the portable ORM cannot see, ` +
        `so they would be silently left behind. Move vectors separately (see docs/db-migration.md) or migrate a database with no vector collections.`,
    );
  }

  // Pre-flight 1b: vectors on the TARGET, symmetric with the source
  // check. A force wipe does not remove vector collections (they live
  // outside the portable tables), so a target holding them could never
  // end up an exact copy of the source — refuse outright, force or not.
  const targetTables = (await tgt.adapter?.listTables?.()) as string[] | undefined;
  if (Array.isArray(targetTables) && targetTables.includes(VECTOR_REGISTRY_TABLE)) {
    throw new YattaError(
      `migrateDatabase: target database holds vector collections (table "${VECTOR_REGISTRY_TABLE}" is present). ` +
        `The migrator copies portable tables only, and a force wipe does not remove vectors, ` +
        `so the target would not end up an exact copy of the source. Move vectors separately (see docs/db-migration.md) or migrate into a database with no vector collections.`,
    );
  }

  // Pre-flight 2: the target must be empty, unless force was given.
  const nonEmpty: Array<{ table: string; count: number }> = [];
  for (const table of order) {
    const count = (await tgt[table].count()) as number;
    if (count > 0) nonEmpty.push({ table, count });
  }
  if (nonEmpty.length > 0 && !options.force) {
    throw new YattaError(
      `migrateDatabase: target is not empty — ${nonEmpty.map((n) => `"${n.table}" (${n.count} row${n.count === 1 ? "" : "s"})`).join(", ")}. ` +
        `Refusing to copy onto existing data. Pass force: true to wipe the target tables first, or point at an empty database.`,
    );
  }
  // Pre-flight 2b: wipe closure for partial runs. Wiping a selected
  // parent deletes its rows; a CASCADE / SET NULL child outside the run
  // would lose its rows (deleted, or nulled) without ever being copied
  // — silently, with ok:true. Refuse that instead: the caller copies
  // the child too, or runs without force. (A RESTRICT child outside the
  // run needs no refusal: it blocks the wipe loudly instead of losing
  // data.) Only tables actually being wiped can destroy anything, so
  // an empty parent never triggers the refusal. A full run has no
  // outside tables, so the check is vacuous there.
  const wipeTables = new Set(nonEmpty.map((n) => n.table));
  if (options.force && options.tables) {
    for (const parent of order) {
      if (!wipeTables.has(parent)) continue;
      for (const [childTable, childSchema] of Object.entries(schema)) {
        if (order.includes(childTable)) continue;
        for (const builder of Object.values(childSchema)) {
          const ref = builder.def.references;
          if (ref?.table === parent && (ref.onDelete === "CASCADE" || ref.onDelete === "SET NULL")) {
            throw new YattaError(
              `migrateDatabase: force cannot wipe "${parent}" — table "${childTable}" is not in this run and its rows reference "${parent}" with ON DELETE ${ref.onDelete}, so wiping "${parent}" would ${ref.onDelete === "CASCADE" ? "delete" : "null out"} rows that are never copied. Copy "${childTable}" in the same run, or migrate without force.`,
            );
          }
        }
      }
    }
  }

  // Pre-flight 2c: undo buffer. Before wiping, read the target's
  // pre-existing rows through the public ORM API, so a later failure
  // can restore them (see restoreUndoBuffer). Bounded: a force run
  // holding more rows than the buffer is refused rather than wiping
  // unrestorably.
  let undoBuffer: Array<{ table: string; rows: Record<string, unknown>[] }> = [];
  let undoReady = false;
  if (options.force && nonEmpty.length > 0) {
    const totalPreExisting = nonEmpty.reduce((n, e) => n + e.count, 0);
    if (totalPreExisting > MAX_MIGRATE_UNDO_ROWS) {
      throw new YattaError(
        `migrateDatabase: force target holds ${totalPreExisting} pre-existing rows, over the undo-buffer limit of ${MAX_MIGRATE_UNDO_ROWS} — refusing to wipe without a restorable backup. Copy into an empty database, or wipe the target by hand first.`,
      );
    }
    for (const { table } of nonEmpty) {
      const pk = primaryKeyColumn(schema[table]!);
      const rows = (await tgt[table].findMany({ orderBy: [{ [pk]: "asc" }] })) as Record<string, unknown>[];
      undoBuffer.push({ table, rows });
    }
    undoReady = true;
  }

  // The wipe is logged up front from the pre-flight counts — the
  // pre-flight pass removes exactly that many rows.
  if (options.force) {
    for (const entry of nonEmpty) {
      warnings.push(`force: wiped ${entry.count} existing row${entry.count === 1 ? "" : "s"} from target table "${entry.table}" before copying.`);
    }
  }

  // Wipe, then copy — inside one try, so any failure after the wipe
  // restores the buffered rows instead of leaving a half-migrated
  // target behind. Failures before the wipe (the guards above) never
  // touched the target and need no restore.
  const tableReports: MigrationTableReport[] = [];
  try {
    if (options.force && wipeTables.size > 0) {
      await wipeTargetTables(tgt, order.filter((t) => wipeTables.has(t)));
    }
  for (const table of order) {
    const tableSchema = schema[table]!;
    const sourceCount = (await src[table].count()) as number;
    const { copied, batches } = await copyTable(src, tgt, table, tableSchema, batchSize, safeProgress);
    const targetCount = (await tgt[table].count()) as number;
    if (targetCount !== sourceCount) {
      throw new YattaError(
        `migrateDatabase: table "${table}" failed verification — source has ${sourceCount} rows, target has ${targetCount} after copying ${copied}.`,
      );
    }
    // Field-by-field sample: rows compared as a MULTISET after
    // canonicalization (NULL vs absent, BigInt vs number all disappear).
    // The sample is ordered by EVERY column, not just the pk: on a
    // pk-less table — or any tied ORDER BY — the two sides may otherwise
    // return different subsets of the first N rows (take: 10 of 12 with
    // all keys tied), and no comparison can fix a subset difference.
    // BLOB columns are left out of the tiebreak (not orderable
    // everywhere); the multiset compare below then only has to survive
    // row-order differences, not subset differences.
    const sampleSize = Math.min(MIGRATE_SAMPLE_ROWS, sourceCount);
    if (sampleSize > 0) {
      const pk = primaryKeyColumn(tableSchema);
      const orderBy = [
        { [pk]: "asc" as const },
        ...Object.keys(tableSchema)
          .filter((c) => c !== pk && tableSchema[c]!.def.type !== "BLOB")
          .map((c) => ({ [c]: "asc" as const })),
      ];
      const [srcRows, tgtRows] = await Promise.all([
        src[table].findMany({ orderBy, take: sampleSize }) as Promise<Record<string, unknown>[]>,
        tgt[table].findMany({ orderBy, take: sampleSize }) as Promise<Record<string, unknown>[]>,
      ]);
      const byCanonical = (r: Record<string, unknown>): string => JSON.stringify(canonicalRowValue(r));
      const cmp = (a: Record<string, unknown>, b: Record<string, unknown>): number => {
        const ca = byCanonical(a);
        const cb = byCanonical(b);
        return ca < cb ? -1 : ca > cb ? 1 : 0;
      };
      const srcSorted = [...srcRows].sort(cmp);
      const tgtSorted = [...tgtRows].sort(cmp);
      for (let i = 0; i < sampleSize; i++) {
        // Rows are compared as returned: findMany yields only schema
        // columns on every driver, and rowsEqual treats NULL and absent
        // as the same value, so no projection is needed here.
        if (!rowsEqual(srcSorted[i]!, tgtSorted[i]!)) {
          throw new YattaError(
            `migrateDatabase: table "${table}" failed verification — row ${i} differs after copying.\n` +
              `source: ${JSON.stringify(canonicalRowValue(srcSorted[i])).slice(0, 500)}\n` +
              `target: ${JSON.stringify(canonicalRowValue(tgtSorted[i])).slice(0, 500)}`,
          );
        }
      }
    }
    // The id sequence follows the copy on every driver now (Table.insert
    // advances it past copied explicit ids), so there is no sequence
    // warning: the next auto-generated id continues past MAX(id).
    const report: MigrationTableReport = {
      table,
      sourceCount,
      copied,
      targetCount,
      verified: true,
      batches,
      warnings: [],
    };
    tableReports.push(report);
    safeProgress({ phase: "table-done", table, copied, sourceCount });
  }

    return { sourceDriver, targetDriver, tables: tableReports, warnings: [...warnings, ...progressWarnings], ok: true };
  } catch (err) {
    // A failure after the wipe: restore the target's pre-existing rows
    // from the undo buffer, then rethrow with the restore outcome
    // attached — the original failure stays first, so its message (and
    // any matcher on it) is unchanged.
    if (!undoReady) throw err;
    let restore: UndoRestoreReport;
    try {
      restore = await restoreUndoBuffer(tgt, schema, undoBuffer);
    } catch (restoreErr) {
      restore = {
        restored: [],
        intact: [],
        failed: [{ table: "(undo log)", error: restoreErr instanceof Error ? restoreErr.message : String(restoreErr) }],
      };
    }
    const detail = err instanceof Error ? err.message : String(err);
    const parts: string[] = [];
    if (restore.restored.length > 0) {
      parts.push(`restored pre-existing rows in ${restore.restored.map((t) => `"${t}"`).join(", ")}`);
    }
    if (restore.intact.length > 0) {
      parts.push(`${restore.intact.map((t) => `"${t}"`).join(", ")} already held its pre-existing rows`);
    }
    if (restore.failed.length > 0) {
      parts.push(
        `FAILED to restore ${restore.failed.map((f) => `"${f.table}" (${f.error})`).join(", ")} — the target may hold copied rows, pre-existing rows, or nothing for those tables; inspect it before retrying`,
      );
    }
    if (parts.length === 0) parts.push("nothing to restore");
    throw new YattaError(`${detail}\nForce-run undo: ${parts.join("; ")}.`);
  }
}
