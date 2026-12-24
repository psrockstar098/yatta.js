// Driver pick-list: `DatabaseDriver.` enum-style picks for createDatabase /
// createAdapter, plain strings still valid, unknown drivers rejected with
// the full pick-list (plain-JS callers included).
import { describe, it, expect } from "bun:test";
import {
  DATABASE_DRIVERS,
  DatabaseDriver,
  YattaError,
  col,
  createAdapter,
  createDatabase,
  isDatabaseDriver,
  type AsyncDatabaseDriver,
  type DatabaseDriver as DatabaseDriverType,
  type DatabaseOptions,
} from "../types/db";

const schema = { users: { id: col.id(), name: col.text() } };

describe("DatabaseDriver pick-list", () => {
  it("lists every driver pick, frozen", () => {
    expect(DatabaseDriver).toEqual({
      Sqlite: "sqlite",
      PGlite: "pglite",
      Turso: "turso",
      DuckDB: "duckdb",
      SurrealDB: "surrealdb",
    });
    expect([...DATABASE_DRIVERS]).toEqual(["sqlite", "pglite", "turso", "duckdb", "surrealdb"]);
    expect(Object.isFrozen(DatabaseDriver)).toBe(true);
    expect(Object.isFrozen(DATABASE_DRIVERS)).toBe(true);
  });

  it("guards unknown values", () => {
    for (const d of DATABASE_DRIVERS) expect(isDatabaseDriver(d)).toBe(true);
    for (const bad of ["postgres", "SQLite", "", 42, null, undefined, {}]) {
      expect(isDatabaseDriver(bad)).toBe(false);
    }
  });

  it("createDatabase accepts the enum pick and the plain string", () => {
    const a = createDatabase({ driver: DatabaseDriver.Sqlite, path: ":memory:", schema, forceNew: true });
    a.users.insert({ name: "enum" });
    expect(a.users.count()).toBe(1);
    const b = createDatabase({ driver: "sqlite", path: ":memory:", schema, forceNew: true });
    expect(b.users.count()).toBe(0);
  });

  it("createAdapter accepts the enum pick", () => {
    const adapter = createAdapter(DatabaseDriver.Sqlite, { path: ":memory:" });
    expect(adapter.driver).toBe("sqlite");
  });

  it("unknown driver throws naming every pick", () => {
    expect(() => createDatabase({ driver: "postgres", schema } as never)).toThrow(YattaError);
    expect(() => createDatabase({ driver: "postgres", schema } as never)).toThrow(
      /Pick one of: "sqlite", "pglite", "turso", "duckdb", "surrealdb"/,
    );
    expect(() => createAdapter("mysql" as never)).toThrow(/Unknown database driver "mysql"/);
  });

  it("types: picks are a closed union (compile-time)", () => {
    const pick: DatabaseDriverType = DatabaseDriver.Turso;
    const asyncPick: AsyncDatabaseDriver = DatabaseDriver.DuckDB;
    const opts: DatabaseOptions = { driver: DatabaseDriver.PGlite, dataDir: "./pgdata" };
    // @ts-expect-error — not a driver pick
    const bad: DatabaseDriverType = "postgres";
    // @ts-expect-error — sqlite is not an async driver
    const badAsync: AsyncDatabaseDriver = DatabaseDriver.Sqlite;
    // @ts-expect-error — pglite options take dataDir, not path
    const badOpts: DatabaseOptions = { driver: DatabaseDriver.PGlite, path: "./x.db" };
    expect([pick, asyncPick, opts.driver, bad, badAsync, badOpts.driver] as unknown[]).toEqual([
      "turso",
      "duckdb",
      "pglite",
      "postgres",
      "sqlite",
      "pglite",
    ]);
  });
});
