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
 *     non-empty target; with --force it wipes the target tables first.
 *   - The source is never written to. (Opening it with the schema may
 *     sync missing tables/indexes, the same as opening it in the app.)
 *   - A source holding vector collections is refused outright — vectors
 *     live in side tables the portable ORM cannot see.
 *   - The run is verified per table (target count equals source count,
 *     plus a field-by-field sample). Any mismatch fails loudly.
 *
 * Exit code is 0 on a verified copy, 1 on any failure.
 */
import { resolve } from "node:path";
import { createDatabase, col, migrateDatabase, type DatabaseSchema } from "../src/types/db";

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

  const schema = await loadSchema(get("--schema"));
  const fromSide = parseSide(from);
  const toSide = parseSide(to);
  console.log(`Migrating ${fromSide.driver} -> ${toSide.driver} (${Object.keys(schema).join(", ")})${force ? " [force: target tables will be wiped first]" : ""}`);

  let source: Db = null;
  let target: Db = null;
  try {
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
