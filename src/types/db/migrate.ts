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
//   `force: true`, and force wipes the target tables first (logged per
//   table) — it never merges or overwrites row by row.
// - Vectors are NOT copied. They live in side tables the portable ORM
//   cannot see (`_yatta_vector_collections`), so a source that holds
//   vector collections is refused outright — never silently left behind.
// - The id sequence is not advanced on PGlite, DuckDB or SurrealDB.
//   `Table.insert` with an explicit id bypasses the session's identity
//   sync on those drivers (verified: next auto id restarts at 1 after
//   copying ids 40–42, while SQLite and Turso continue at 43), so the
//   report warns loudly per table and the doc explains the fix. The
//   migrator itself has no portable way to advance a sequence.
// - Rows are projected to the schema's columns on read and write: a
//   driver may hand back internal columns (PGlite's generated
//   `__yatta_tsv` search column leaks into `findMany` results) that the
//   other side never has and that fail an insert as "no such column".
//   (`Expected none | string but found NULL`), so rows written to a
//   SurrealDB target have null-valued nullable columns stripped (the
//   field is stored as NONE, which reads back as the same logical null).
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
/** The vectors module's registry table: its presence means the source holds vector collections. */
const VECTOR_REGISTRY_TABLE = "_yatta_vector_collections";
/** Drivers whose id sequence does not follow explicit inserts through `Table.insert`. */
const SEQUENCE_STALL_DRIVERS: ReadonlySet<string> = new Set(["pglite", "duckdb", "surrealdb"]);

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
  /** Warnings across all tables (sequence stalls, skipped references). */
  warnings: string[];
  ok: boolean;
}

/** A database proxy as the migrator sees it: tables as properties, plus the YattaDB fields it reads. */
type AnyDb = Record<string, any> & {
  mode?: unknown;
  adapter?: { driver?: unknown; listTables?: () => unknown };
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

/**
 * A row is the schema's columns. A driver may hand back internal columns
 * that are not in the schema — PGlite's `findMany` leaks its generated
 * `__yatta_tsv` search column into returned rows, for example — and
 * feeding one back into an insert fails on the target ("no such column").
 * Drop anything the schema does not declare, on read and on write alike.
 */
function projectRow(row: Record<string, unknown>, tableSchema: TableSchema): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const colName of Object.keys(tableSchema)) {
    if (colName in row) out[colName] = row[colName];
  }
  return out;
}

/**
 * SurrealDB rejects an explicit JSON null for a nullable column
 * (`Expected none | string but found NULL`): its nullable fields want
 * NONE, i.e. the field absent. Strip null-valued nullable columns on
 * SurrealDB targets only; every other driver stores the null as-is.
 * A null in a non-nullable column is corrupt source data — it is left in
 * place so the target fails loudly instead of being silently dropped.
 */
function adaptRowForTarget(
  row: Record<string, unknown>,
  tableSchema: TableSchema,
  targetDriver: string,
): Record<string, unknown> {
  const out = projectRow(row, tableSchema);
  if (targetDriver !== "surrealdb") return out;
  for (const [colName, builder] of Object.entries(tableSchema)) {
    if (builder.def.notNull === false && out[colName] === null) delete out[colName];
  }
  return out;
}

/**
 * Copy one table's rows from `source` to `target`, inside a single
 * transaction on the target. Async targets stream batches inside the
 * transaction; sync targets (SQLite) cannot await source reads inside a
 * sync callback, so the whole table is buffered first and written in
 * one sync transaction. Either way a failed table rolls back whole.
 */
async function copyTable(
  source: AnyDb,
  target: AnyDb,
  table: string,
  tableSchema: TableSchema,
  targetDriver: string,
  batchSize: number,
  onProgress?: MigrationOptions["onProgress"],
): Promise<{ copied: number; batches: number }> {
  const pk = primaryKeyColumn(tableSchema);
  const sourceCount = (await source[table].count()) as number;
  let copied = 0;
  let batches = 0;

  const writeRow = async (tx: AnyDb, row: Record<string, unknown>): Promise<void> => {
    await tx[table].insert(adaptRowForTarget(row, tableSchema, targetDriver));
  };

  if (dbMode(target) === "sync") {
    const rows = (await source[table].findMany({ orderBy: [{ [pk]: "asc" }] })) as Record<string, unknown>[];
    (target.transaction as (fn: (tx: AnyDb) => unknown) => unknown)((tx) => {
      for (const row of rows) {
        // Sync path: no await inside a sync transaction — the row is
        // written by the call itself, and the loop is the batch.
        void (tx[table].insert(adaptRowForTarget(row, tableSchema, targetDriver)) as unknown);
      }
    });
    copied = rows.length;
    batches = rows.length === 0 ? 0 : 1;
    onProgress?.({ phase: "batch", table, copied, sourceCount });
  } else {
    await (target.transaction as (fn: (tx: AnyDb) => Promise<void>) => Promise<void>)(async (tx) => {
      let skip = 0;
      for (;;) {
        const rows = (await source[table].findMany({
          orderBy: [{ [pk]: "asc" }],
          take: batchSize,
          skip,
        })) as Record<string, unknown>[];
        if (rows.length === 0) break;
        for (const row of rows) await writeRow(tx, row);
        skip += rows.length;
        copied += rows.length;
        batches += 1;
        onProgress?.({ phase: "batch", table, copied, sourceCount });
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
  const batchSize = options.batchSize ?? DEFAULT_MIGRATE_BATCH_SIZE;
  if (!Number.isInteger(batchSize) || batchSize < 1) {
    throw new YattaError(`migrateDatabase: batchSize must be a positive integer, got ${String(batchSize)}.`);
  }

  const order = migrationOrder(schema, options.tables);
  const warnings: string[] = [];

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
  if (nonEmpty.length > 0) {
    // Wipe children first so foreign keys never complain on delete.
    for (const table of [...order].reverse()) {
      const entry = nonEmpty.find((n) => n.table === table);
      if (!entry) continue;
      const res = (await tgt[table].delete({ where: {}, allowAll: true })) as { changes: number };
      warnings.push(`force: wiped ${res.changes} existing rows from target table "${table}" before copying.`);
    }
  }

  const tableReports: MigrationTableReport[] = [];
  for (const table of order) {
    const tableSchema = schema[table]!;
    const sourceCount = (await src[table].count()) as number;
    const { copied, batches } = await copyTable(src, tgt, table, tableSchema, targetDriver, batchSize, options.onProgress);
    const targetCount = (await tgt[table].count()) as number;
    if (targetCount !== sourceCount) {
      throw new YattaError(
        `migrateDatabase: table "${table}" failed verification — source has ${sourceCount} rows, target has ${targetCount} after copying ${copied}.`,
      );
    }
    // Field-by-field sample: the first rows by primary key, compared after
    // canonicalization (NULL vs absent, BigInt vs number all disappear).
    const tableWarnings: string[] = [];
    const sampleSize = Math.min(MIGRATE_SAMPLE_ROWS, sourceCount);
    if (sampleSize > 0) {
      const pk = primaryKeyColumn(tableSchema);
      const [srcRows, tgtRows] = await Promise.all([
        src[table].findMany({ orderBy: [{ [pk]: "asc" }], take: sampleSize }) as Promise<Record<string, unknown>[]>,
        tgt[table].findMany({ orderBy: [{ [pk]: "asc" }], take: sampleSize }) as Promise<Record<string, unknown>[]>,
      ]);
      for (let i = 0; i < sampleSize; i++) {
        // Project to schema columns first: a driver may hand back internal
        // columns (PGlite's __yatta_tsv) that the other side never has.
        if (!rowsEqual(projectRow(srcRows[i]!, tableSchema), projectRow(tgtRows[i]!, tableSchema))) {
          throw new YattaError(
            `migrateDatabase: table "${table}" failed verification — row ${i} differs after copying.\n` +
              `source: ${JSON.stringify(canonicalRowValue(srcRows[i])).slice(0, 500)}\n` +
              `target: ${JSON.stringify(canonicalRowValue(tgtRows[i])).slice(0, 500)}`,
          );
        }
      }
    }
    // The id sequence does not follow explicit inserts through Table.insert
    // on these drivers (verified live), so warn loudly: new rows will take
    // low ids first and collide with copied ids once the sequence reaches
    // them. SQLite and Turso continue past the copied max and need no warning.
    const hasAutoPk = Object.values(tableSchema).some((b) => b.def.autoIncrement);
    if (hasAutoPk && copied > 0 && SEQUENCE_STALL_DRIVERS.has(targetDriver)) {
      tableWarnings.push(
        `Table "${table}": target "${targetDriver}" does not advance its id sequence past copied explicit ids — ` +
          `the next auto-generated id restarts low and will collide with copied ids once it reaches them. ` +
          `Advance the sequence past MAX(id) with the driver's own tooling before inserting new rows (see docs/db-migration.md).`,
      );
    }
    warnings.push(...tableWarnings);
    const report: MigrationTableReport = {
      table,
      sourceCount,
      copied,
      targetCount,
      verified: true,
      batches,
      warnings: tableWarnings,
    };
    tableReports.push(report);
    options.onProgress?.({ phase: "table-done", table, copied, sourceCount });
  }

  return { sourceDriver, targetDriver, tables: tableReports, warnings, ok: true };
}
