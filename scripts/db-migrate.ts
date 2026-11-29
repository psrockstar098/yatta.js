#!/usr/bin/env bun
/**
 * Yatta.js database migration — copy a database's rows from one driver to
 * another, through the PUBLIC portable ORM API only.
 *
 *   bun scripts/db-migrate.ts --from sqlite:./app.db --to pglite:./pgdata
 *   bun scripts/db-migrate.ts --from sqlite:./app.db --to turso:file:./t.db --schema ./my-schema.ts
 *
 * Each side is `driver:location`, split on the first colon:
 *   sqlite:path      — path is the database file (":memory:" works too)
 *   pglite:dataDir   — location is the PGlite data directory
 *   turso:url        — location is the libSQL URL (usually file:./app.db)
 *   duckdb:path      — path is the database file
 *   surrealdb:url    — location is the URL (usually mem://)
 *
 * The schema comes from `--schema <file>` — a TypeScript module exporting
 * `schema` (named export, or `default.schema`). Without it, a small demo
 * schema (users + posts) is used, so the tool's plumbing can be tried on
 * empty databases. Real migrations always pass their own schema file.
 *
 * Safety (see docs/db-migration.md for the full story):
 *   - The target must be empty. Without --force the tool refuses a
 *     non-empty target; with --force it wipes the target tables first
 *     in a separate pre-flight pass, children-first (one transaction
 *     on native drivers, outside any transaction on emulated ones),
 *     and a failed run restores the wiped rows from an undo buffer.
 *     A source or target holding vector collections is refused
 *     outright — vectors live in side tables the portable ORM cannot see.
 *   - The source is never written to. (Opening it with the schema may
 *     sync missing tables/indexes, the same as opening it in the app.)
 *   - The run is verified per table (target count equals source count,
 *     plus a field-by-field sample compared as a multiset). Any mismatch fails loudly.
 *
 * Exit code is 0 on a verified copy, 1 on any failure.
 */
import { resolve, extname, join } from "node:path";
import { createDatabase, col, migrateDatabase, resolveDatabasePath, type DatabaseSchema } from "../src/types/db";

const DEMO_SCHEMA = {
  users: {
    id: col.id(),
    name: col.text().searchable(),
    bio: col.text().searchable(),
    age: col.integer(),
    active: col.boolean(),
    createdAt: col.createdAt(),
  },
  posts: {
    id: col.id(),
    title: col.text().searchable(),
    authorId: col.integer().references("users.id", { onDelete: "CASCADE" }),
  },
};

type Db = any;

function usage(): string {
  return [
    "Usage: bun scripts/db-migrate.ts --from <driver:location> --to <driver:location> [options]",
    "",
    "  --from sqlite:./app.db --to pglite:./pgdata",
    "  --schema ./my-schema.ts   TS module exporting `schema` (default: demo users+posts schema)",
    "  --force                   wipe non-empty target tables first (default: refuse)",
    "  --batch <n>               rows per batch (default 500)",
    "  --tables users,posts      copy only these tables (default: all)",
    "  --help                    this text",
    "",
    "Flags also accept --flag=value form (e.g. --from=sqlite:./app.db).",
  ].join("\n");
}

function parseSide(value: string): { driver: string; location: string } {
  const i = value.indexOf(":");
  if (i <= 0) throw new Error(`expected driver:location, got "${value}" (e.g. sqlite:./app.db)`);
  return { driver: value.slice(0, i), location: value.slice(i + 1) };
}

function optionsFor(driver: string, location: string, schema: DatabaseSchema): any {
  switch (driver) {
    case "sqlite":
      return { path: location, schema };
    case "pglite":
      return { driver: "pglite", dataDir: location, schema };
    case "turso":
      return { driver: "turso", url: location, schema };
    case "duckdb":
      return { driver: "duckdb", path: location, schema };
    case "surrealdb":
      return { driver: "surrealdb", url: location, schema };
    default:
      throw new Error(`unknown driver "${driver}" (sqlite, pglite, turso, duckdb, surrealdb)`);
  }
}

/**
 * Resolved absolute path of a persistent local location, or null for
 * in-memory / remote locations (distinct per connection, never the same
 * database). Compared BEFORE opening anything, so a same-file pair is
 * refused before any handle exists that could wipe the source. Mirrors
 * each adapter's own resolution (extensionless sqlite/duckdb paths gain
 * `app.db` / `app.duckdb`); migrateDatabase re-checks the adapter's
 * resolved path as the authoritative guard.
 */
function canonicalLocation(driver: string, location: string): string | null {
  switch (driver) {
    case "sqlite":
      if (location === ":memory:") return null;
      return resolveDatabasePath(location);
    case "duckdb": {
      if (location === ":memory:") return null;
      const hasExtension = extname(location) !== "";
      const file = !hasExtension || location.endsWith("/") || location.endsWith("\\")
        ? join(location, "app.duckdb")
        : location;
      return resolve(file);
    }
    case "pglite":
      if (location === ":memory:") return null;
      return resolve(location);
    case "turso": {
      if (location === ":memory:" || location === "file::memory:" || location.startsWith("file::memory:?")) return null;
      if (location.startsWith("file:")) {
        return resolve(location.slice("file:".length).replace(/^\/+/, "/"));
      }
      return null; // remote libsql URL — migrateDatabase checks the adapter path.
    }
    default:
      return null;
  }
}

async function loadSchema(path: string | null): Promise<DatabaseSchema> {
  if (!path) {
    console.log("No --schema given — using the demo schema (users + posts). Pass --schema for a real migration.");
    return DEMO_SCHEMA;
  }
  const mod = await import(resolve(path));
  const schema = mod.schema ?? mod.default?.schema ?? mod.default;
  if (!schema || typeof schema !== "object") {
    throw new Error(`schema file "${path}" does not export a schema object (export const schema = {...}).`);
  }
  return schema as DatabaseSchema;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log(usage());
    return 0;
  }
  const get = (flag: string): string | null => {
    const eq = args.find((a) => a.startsWith(`${flag}=`));
    if (eq !== undefined) return eq.slice(flag.length + 1);
    const i = args.indexOf(flag);
    return i >= 0 && i + 1 < args.length ? args[i + 1]! : null;
  };
  const from = get("--from");
  const to = get("--to");
  if (!from || !to) {
    console.error(usage());
    return 1;
  }
  const force = args.includes("--force");
  const batchRaw = get("--batch");
  const batchSize = batchRaw === null ? undefined : Number(batchRaw);
  if (batchRaw !== null && (!Number.isInteger(batchSize) || (batchSize as number) < 1)) {
    console.error(`--batch must be a positive integer, got "${batchRaw}".`);
    return 1;
  }
  const tablesRaw = get("--tables");
  const tables = tablesRaw === null ? undefined : tablesRaw.split(",").map((t) => t.trim()).filter(Boolean);

  let source: Db = null;
  let target: Db = null;
  try {
    // Parsing and schema loading live inside the try: a bad --from, a
    // missing schema export, or a same-location pair fails cleanly with
    // FAILED + exit 1 instead of an uncaught stack trace.
    const schema = await loadSchema(get("--schema"));
    const fromSide = parseSide(from);
    const toSide = parseSide(to);
    const fromLoc = canonicalLocation(fromSide.driver, fromSide.location);
    const toLoc = canonicalLocation(toSide.driver, toSide.location);
    // No driver comparison here: sqlite and turso resolve the same file
    // to the same path (both are libSQL/SQLite files), so a cross-driver
    // pair on one file is the same store and is refused before opening
    // anything, exactly like a same-driver pair.
    if (fromLoc !== null && fromLoc === toLoc) {
      throw new Error(
        `source and target are the same ${fromSide.driver} database at "${fromLoc}" (same location) — refusing to copy a database onto itself.`,
      );
    }
    console.log(`Migrating ${fromSide.driver} -> ${toSide.driver} (${Object.keys(schema).join(", ")})${force ? " [force: target tables will be wiped first]" : ""}`);

    source = await createDatabase(optionsFor(fromSide.driver, fromSide.location, schema));
    target = await createDatabase(optionsFor(toSide.driver, toSide.location, schema));
    const report = await migrateDatabase(source, target, schema, {
      batchSize,
      force,
      tables,
      onProgress: (e) => {
        if (e.phase === "table-done") console.log(`  ${e.table}: ${e.copied}/${e.sourceCount} rows verified`);
      },
    });
    console.log("");
    console.log(`OK: ${report.sourceDriver} -> ${report.targetDriver}, ${report.tables.length} table(s), all verified.`);
    for (const t of report.tables) {
      console.log(`  ${t.table}: ${t.copied} rows in ${t.batches} batch(es)`);
      for (const w of t.warnings) console.log(`  WARNING: ${w}`);
    }
    for (const w of report.warnings.filter((w) => !report.tables.some((t) => t.warnings.includes(w)))) {
      console.log(`  WARNING: ${w}`);
    }
    return 0;
  } catch (err: any) {
    console.error(`FAILED: ${err?.message ?? err}`);
    return 1;
  } finally {
    try { if (target) await target.close(); } catch { /* already closed */ }
    try { if (source) await source.close(); } catch { /* already closed */ }
  }
}

process.exitCode = await main();
