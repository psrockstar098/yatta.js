// Database factory: createDatabase, the TypedDatabase proxy type, the
// global DB accessor, and the connect() helper.
//
// Split from src/types/db.ts (Phase 1 of the multi-database ORM refactor).
// Phase 2: createDatabase is overloaded — a SQLite database returns its
// typed proxy synchronously (exactly as before); PGlite, Turso, DuckDB,
// and SurrealDB return a Promise of the async proxy, resolved after the
// driver connects and the schema syncs.

import fs from "node:fs";
import path from "node:path";
import { assertDatabaseDriver, type ExecutionMode } from "./adapter";
import { YattaError } from "./errors";
import { YattaDB, registryKeyForOptions } from "./engine";
import type {
  DatabaseOptions,
  DuckDBDatabaseOptions,
  PgliteDatabaseOptions,
  SqliteDatabaseOptions,
  SurrealDBDatabaseOptions,
  TursoDatabaseOptions,
} from "./engine";
import { dbRegistry, getDefaultDatabase, resolveDatabasePath, setDefaultDatabase } from "./registry";
import type { DatabaseSchema, InferInsert, InferRow, RegisteredSchema } from "./schema";
import type { Table } from "./table";

/**
 * Relational linker: attaches an already-loaded record to its parent.
 *
 * Also accepts database options, in which case it builds a database — the two
 * forms are distinguished by shape, since a record has no `path` or `driver`.
 *
 * @example
 * ```ts
 * const db = connect({ path: "./app.db", schema });
 * const post = connect({ ...postRow, author: connect(authorRow) });
 * ```
 */
export function connect<T>(row: T): T;
export function connect<S extends DatabaseSchema>(
  options?: DatabaseOptions & { schema?: S },
): TypedDatabase<S, "sync"> | Promise<AsyncTypedDatabase<S>>;
export function connect(input: any): any {
  if (
    input !== null &&
    typeof input === "object" &&
    !Array.isArray(input) &&
    ("path" in input || "driver" in input || "schema" in input)
  ) {
    return createDatabase(input);
  }
  return input;
}
// ──────────────────────────────────────────────────────────────────────────
// 7. Typed Database Proxy & Global Registry
// ──────────────────────────────────────────────────────────────────────────

/**
 * Type-safe database interface offering table properties (`db.users`),
 * callable table lookup (`db("users")`), and raw SQL / administration methods.
 *
 * Generic over the execution mode `M`: `"sync"` for SQLite (every method
 * returns its plain value, exactly as before) and `"async"` for PGlite,
 * Turso, DuckDB, and SurrealDB (every method returns a Promise).
 *
 * @template S Database schema type.
 * @template M Execution mode (`"sync"` or `"async"`).
 */
export type TypedDatabase<S extends DatabaseSchema = DatabaseSchema, M extends ExecutionMode = "sync"> = YattaDB<M> & {
  readonly [K in keyof S]: Table<InferRow<S[K]>, InferInsert<S[K]>, M>;
} & {
  <K extends keyof S>(tableName: K): Table<InferRow<S[K]>, InferInsert<S[K]>, M>;
  (): TypedDatabase<S, M>;
  (tableName: string): Table<any, any, M>;
};

/** A typed database over an async driver (PGlite, Turso, DuckDB, SurrealDB). */
export type AsyncTypedDatabase<S extends DatabaseSchema = DatabaseSchema> = TypedDatabase<S, "async">;
/**
 * Resolves and normalizes an input database path to an absolute filesystem path.
 * Lives in `./registry` (re-exported here so existing imports keep working).
 */
export { resolveDatabasePath } from "./registry";

/** Automatically discovers and loads a database file if not yet imported */
function tryAutoLoadDatabase(): void {
  if (getDefaultDatabase()) return;

  const cwd = process.cwd();
  const candidates = [
    path.join(cwd, "src", "database", "db.ts"),
    path.join(cwd, "src", "database", "db.js"),
    path.join(cwd, "src", "database", "index.ts"),
    path.join(cwd, "src", "database", "index.js"),
    path.join(cwd, "src", "db.ts"),
    path.join(cwd, "src", "db", "index.ts"),
    path.join(cwd, "database", "db.ts"),
    path.join(cwd, "db.ts"),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      try {
        require(candidate);
        if (getDefaultDatabase()) break;
      } catch (err) {
        console.warn(`[yatta-db] Note: Auto-loading "${candidate}" encountered:`, err);
      }
    }
  }
}

/**
 * A schema's fingerprint: sorted table names with their sorted column
 * names. Two schemas with the same fingerprint name the same tables and
 * columns, so a cached database built for one can serve the other; any
 * difference means the cached proxy is stale for the request.
 */
function schemaFingerprint(schema: DatabaseSchema | undefined): string {
  if (!schema) return "";
  return Object.keys(schema)
    .sort()
    .map((t) => `${t}(${Object.keys(schema[t] ?? {}).sort().join(",")})`)
    .join("|");
}

/** Human-readable list of what differs between two schema fingerprints. */
function schemaDifferences(cached: DatabaseSchema | undefined, requested: DatabaseSchema): string[] {
  const diffs: string[] = [];
  const cachedTables = Object.keys(cached ?? {});
  const requestedTables = Object.keys(requested);
  for (const t of requestedTables) {
    if (!cachedTables.includes(t)) {
      diffs.push(`table "${t}" is in the requested schema but not in the cached database`);
    } else if (
      Object.keys(requested[t] ?? {}).sort().join(",") !== Object.keys((cached as DatabaseSchema)[t] ?? {}).sort().join(",")
    ) {
      diffs.push(`table "${t}" has different columns in the requested schema`);
    }
  }
  for (const t of cachedTables) {
    if (!requestedTables.includes(t)) {
      diffs.push(`table "${t}" is in the cached database but not in the requested schema`);
    }
  }
  return diffs;
}

/**
 * Creates, configures, and synchronizes a type-safe {@link TypedDatabase} instance.
 *
 * Automatically:
 * - Initializes WAL mode and foreign keys in SQLite
 * - Synchronizes schemas, creating missing tables and columns
 * - Returns a typed proxy allowing direct `db.users` table access
 * - Registers the database globally for zero-import `DB` usage
 *
 * SQLite (the default, or `driver: "sqlite"`) returns the proxy
 * synchronously, exactly as before. PGlite, Turso, DuckDB, and SurrealDB
 * return a Promise of the async proxy: the driver connects and the schema
 * syncs before it resolves, so `await createDatabase(...)` is ready to use.
 * The registry key is per-driver (`registryKeyForOptions`), so a PGlite
 * database is never cached under a SQLite path key. A cached database is
 * returned only for the schema it was created with: opening the same
 * location with a different schema throws a `YattaError` naming the
 * difference (pass `forceNew: true` for a separate instance). An async
 * database registers only after its init succeeds, so a failed init
 * leaves nothing behind and the next open retries instead of resolving
 * a dead proxy.
 *
 * @template S Database schema type.
 * @param options Database configuration options.
 * @returns Configured {@link TypedDatabase} instance (or a Promise of it for async drivers).
 *
 * @example
 * ```ts
 * import { col, createDatabase } from "./db";
 *
 * export const schema = {
 *   users: {
 *     id: col.uuid(),
 *     name: col.text(),
 *     email: col.text().unique(),
 *     createdAt: col.createdAt(),
 *   },
 * };
 *
 * export const db = createDatabase({
 *   path: "Database/app.db",
 *   schema,
 * });
 *
 * const user = db.users.insert({ name: "Bob", email: "bob@example.com" });
 * ```
 *
 * @example
 * ```ts
 * // PGlite (async — await it):
 * export const db = await createDatabase({
 *   driver: DatabaseDriver.PGlite, // or "pglite"
 *   dataDir: "./pgdata",
 *   schema,
 * });
 * const user = await db.users.insert({ name: "Bob", email: "bob@example.com" });
 * ```
 */
// One overload per driver pick: typing `driver:` lists every pick, and
// each pick then only offers its own options (PGlite: dataDir, Turso: url…).
export function createDatabase<S extends DatabaseSchema = DatabaseSchema>(
  options: Omit<SqliteDatabaseOptions, "schema"> & { schema?: S },
): TypedDatabase<S, "sync">;
export function createDatabase<S extends DatabaseSchema = DatabaseSchema>(
  options: Omit<PgliteDatabaseOptions, "schema"> & { schema?: S },
): Promise<AsyncTypedDatabase<S>>;
export function createDatabase<S extends DatabaseSchema = DatabaseSchema>(
  options: Omit<TursoDatabaseOptions, "schema"> & { schema?: S },
): Promise<AsyncTypedDatabase<S>>;
export function createDatabase<S extends DatabaseSchema = DatabaseSchema>(
  options: Omit<DuckDBDatabaseOptions, "schema"> & { schema?: S },
): Promise<AsyncTypedDatabase<S>>;
export function createDatabase<S extends DatabaseSchema = DatabaseSchema>(
  options: Omit<SurrealDBDatabaseOptions, "schema"> & { schema?: S },
): Promise<AsyncTypedDatabase<S>>;
export function createDatabase<S extends DatabaseSchema = DatabaseSchema>(
  options: DatabaseOptions & { schema?: S } = {},
): TypedDatabase<S, "sync"> | Promise<AsyncTypedDatabase<S>> {
  const driver = options.driver ?? "sqlite";
  assertDatabaseDriver(driver);
  const registryKey = registryKeyForOptions(options);

  if (!options.forceNew && dbRegistry.has(registryKey)) {
    const cached = dbRegistry.get(registryKey) as TypedDatabase<S, any>;
    if (options.schema) {
      // A cache hit used to return the first database's proxy whatever
      // schema was asked for, so the caller got a stale db: `db.widgets`
      // was undefined (a cryptic TypeError on first use) while `db.users`
      // silently answered from the old schema. A different schema for the
      // same location is a loud error naming the difference, not a stale db.
      const cachedSchema = (cached as unknown as { schema?: DatabaseSchema }).schema;
      if (schemaFingerprint(cachedSchema) !== schemaFingerprint(options.schema)) {
        throw new YattaError(
          `createDatabase() schema mismatch for "${registryKey}": ` +
            `${schemaDifferences(cachedSchema, options.schema).join("; ")}. ` +
            `Pass forceNew: true for a separate instance, or open the same schema.`,
        );
      }
    }
    setDefaultDatabase(cached as unknown as TypedDatabase<any>);
    // An async database was already initialized when it was first created,
    // so the cached proxy resolves immediately.
    return driver === "sqlite"
      ? (cached as TypedDatabase<S, "sync">)
      : Promise.resolve(cached as unknown as AsyncTypedDatabase<S>);
  }

  const db = new YattaDB(options);

  if (options.schema) {
    for (const tableName of Object.keys(options.schema)) {
      if (tableName in db) {
        throw new YattaError(
          `Table name "${tableName}" collides with a reserved YattaDB property/method. ` +
            `Rename the table, or access it explicitly via db.table("${tableName}") instead.`,
        );
      }
    }
  }

  const targetFn = function (tableName?: string) {
    if (!tableName) return proxy;
    return db.table(tableName);
  };

  const proxy = new Proxy(targetFn, {
    get(_target, prop, receiver) {
      if (prop === "transaction") {
        return function <R>(fn: (tx: TypedDatabase<S>) => R): R {
          return db.transaction(() => fn(proxy as unknown as TypedDatabase<S>));
        };
      }
      if (prop in db) {
        const val = (db as any)[prop];
        return typeof val === "function" ? val.bind(db) : val;
      }
      if (typeof prop === "string" && db.schema && prop in db.schema) {
        return db.table(prop);
      }
      return Reflect.get(db, prop, receiver);
    },
    set(_target, prop, value) {
      (db as any)[prop] = value;
      return true;
    },
    has(_target, prop) {
      return prop in db || (typeof prop === "string" && !!db.schema && prop in db.schema);
    },
    apply(_target, _thisArg, argArray) {
      const [tableName] = argArray;
      if (!tableName) return proxy;
      return db.table(tableName);
    },
    getPrototypeOf() {
      return Object.getPrototypeOf(db);
    },
  }) as unknown as TypedDatabase<S, any>;

  if (driver === "sqlite") {
    dbRegistry.set(registryKey, proxy as unknown as TypedDatabase<any>);
    setDefaultDatabase(proxy as unknown as TypedDatabase<any>);
    return proxy as TypedDatabase<S, "sync">;
  }
  // Async drivers connect + sync schema before the proxy is handed out —
  // and only register once that succeeds. Registering first used to leave
  // a dead proxy in the registry (and as the default database) when init
  // rejected, so the next createDatabase for the same location resolved
  // the dead proxy instead of retrying.
  return (async () => {
    await db.initialize();
    dbRegistry.set(registryKey, proxy as unknown as TypedDatabase<any>);
    setDefaultDatabase(proxy as unknown as TypedDatabase<any>);
    return proxy as AsyncTypedDatabase<S>;
  })();
}

// ──────────────────────────────────────────────────────────────────────────
// 8. 100% Type-Safe DB Accessor via Declaration Merging
// ──────────────────────────────────────────────────────────────────────────

/**
 * Callable signature of the global `DB` accessor.
 *
 * @template S Registered database schema.
 */
export interface DBFunction<S extends DatabaseSchema = RegisteredSchema> {
  <CustomSchema extends DatabaseSchema = S>(): TypedDatabase<CustomSchema>;
  <K extends keyof S>(tableName: K): Table<InferRow<S[K]>, InferInsert<S[K]>>;
  <T extends Record<string, any> = Record<string, any>, TInsert extends Record<string, any> = Partial<T>>(
    tableName: string,
  ): Table<T, TInsert>;
}

/**
 * Combined type of the global `DB` accessor: function call, table property accessors, and YattaDB engine methods.
 *
 * @template S Registered database schema.
 */
export type DBProxy<S extends DatabaseSchema = RegisteredSchema> = DBFunction<S> & {
  readonly [K in keyof S]: Table<InferRow<S[K]>, InferInsert<S[K]>>;
} & YattaDB;

/**
 * Callable signature of the global `DB` accessor over an async driver
 * (PGlite, Turso, DuckDB, SurrealDB).
 *
 * @template S Registered database schema.
 */
export interface AsyncDBFunction<S extends DatabaseSchema = RegisteredSchema> {
  <CustomSchema extends DatabaseSchema = S>(): AsyncTypedDatabase<CustomSchema>;
  <K extends keyof S>(tableName: K): Table<InferRow<S[K]>, InferInsert<S[K]>, "async">;
  <T extends Record<string, any> = Record<string, any>, TInsert extends Record<string, any> = Partial<T>>(
    tableName: string,
  ): Table<T, TInsert, "async">;
}

/**
 * Combined type of the global `DB` accessor over an async driver: function
 * call, table property accessors, and YattaDB engine methods (all async).
 *
 * @template S Registered database schema.
 */
export type AsyncDBProxy<S extends DatabaseSchema = RegisteredSchema> = AsyncDBFunction<S> & {
  readonly [K in keyof S]: Table<InferRow<S[K]>, InferInsert<S[K]>, "async">;
} & YattaDB<"async">;

const dbCaller = function (tableOrPath?: string) {
  let activeDb = getDefaultDatabase();
  if (!activeDb) {
    tryAutoLoadDatabase();
    activeDb = getDefaultDatabase();
  }

  if (!activeDb) {
    throw new YattaError(
      `Database has not been initialized yet.\n` +
        `To fix this:\n` +
        `  1. In "src/main.ts", import your database setup: import "./database/db";\n` +
        `  2. Or in this file, import "db" directly: import { db } from "../database/db";`,
    );
  }

  if (!tableOrPath) {
    return activeDb;
  }

  if (dbRegistry.has(tableOrPath)) {
    return dbRegistry.get(tableOrPath);
  }
  const resolved = resolveDatabasePath(tableOrPath);
  if (dbRegistry.has(resolved)) {
    return dbRegistry.get(resolved);
  }

  return activeDb.table(tableOrPath);
};

/**
 * 100% Type-Safe Global Database Accessor.
 *
 * When augmented via `declare module "../types/db" { interface Register { schema: typeof schema } }`,
 * provides complete intellisense and type-safety across all files in your project without needing
 * to pass `db` instances around.
 *
 * @example
 * ```ts
 * import { DB } from "./db";
 *
 * // Direct typed access with full autocomplete:
 * const users = DB.users.findMany();
 * const count = DB.users.count();
 * const table = DB("users");
 * ```
 */
export const DB: DBProxy = new Proxy(dbCaller, {
  apply(_target, _thisArg, argArray) {
    return dbCaller(argArray[0]);
  },
  get(_target, prop, receiver) {
    if (prop === "name" || prop === "length" || prop === "prototype" || prop === Symbol.toPrimitive) {
      return Reflect.get(_target, prop, receiver);
    }

    let activeDb = getDefaultDatabase();
    if (!activeDb) {
      tryAutoLoadDatabase();
      activeDb = getDefaultDatabase();
    }

    if (!activeDb) {
      throw new YattaError(
        `Database has not been initialized yet. Cannot access "DB.${String(prop)}".\n` +
          `To fix this:\n` +
          `  1. In "src/main.ts", import your database setup: import "./database/db";\n` +
          `  2. Or import "db" directly from your database file: import { db } from "../database/db";`,
      );
    }

    return (activeDb as any)[prop];
  },
}) as unknown as DBProxy;