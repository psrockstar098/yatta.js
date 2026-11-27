// Cross-adapter migration through the PUBLIC surface: copy a seeded source
// database to an empty target on another driver and prove the data arrives
// intact — counts, full-row equality, foreign keys, and search.
// Real backends only, never mocks. PGlite opens are slow (~6s), so the
// suite keeps the row counts small (25 users, 10 posts) and reuses one
// schema + seed for every pair.
import { describe, it, expect, afterEach } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import {
  createDatabase,
  col,
  canonicalRowValue,
  migrateDatabase,
} from "../types/db";
import { registryKeyForOptions } from "../types/db/engine";

const schema = {
  users: {
    id: col.id(),
    name: col.text().searchable(),
    bio: col.text().searchable(),
    age: col.integer(),
    score: col.real(),
    active: col.boolean(),
    meta: col.json<{ theme: string }>(),
    role: col.enum(["admin", "user", "guest"]),
    nick: col.text().nullable(),
    createdAt: col.createdAt(),
  },
  posts: {
    id: col.id(),
    title: col.text().searchable(),
    authorId: col.integer().references("users.id", { onDelete: "CASCADE" }),
  },
};

type Db = any;
type Driver = "sqlite" | "pglite" | "turso" | "duckdb" | "surrealdb";

const dirs: string[] = [];
const openDbs: Db[] = [];
afterEach(async () => {
  for (const db of openDbs.splice(0)) {
    try { await db.close(); } catch { /* already closed */ }
  }
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function freshDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "yatta-db-migrate-"));
  dirs.push(dir);
  return dir;
}

async function openDriver(driver: Driver, dir: string, tag: string): Promise<Db> {
  const opts: any =
    driver === "sqlite"
      ? { path: join(dir, `${tag}.db`), schema, forceNew: true }
      : driver === "pglite"
        ? { driver, dataDir: join(dir, `${tag}-pgdata`), schema, forceNew: true }
        : driver === "turso"
          ? { driver, url: `file:${join(dir, `${tag}.db`)}`, schema, forceNew: true }
          : driver === "duckdb"
            ? { driver, path: join(dir, `${tag}.duckdb`), schema, forceNew: true }
            : { driver, url: "mem://", schema, forceNew: true };
  const db = await createDatabase(opts);
  openDbs.push(db);
  return db;
}

function userRow(i: number): Record<string, unknown> {
  return {
    name: `User ${i} Zoë 🎉`,
    bio: i % 5 === 0 ? "owns a laptop and writes code" : "writes code and reads books",
    age: 18 + (i % 60),
    score: i + 0.5,
    active: i % 3 !== 0,
    meta: { theme: i % 2 === 0 ? "dark" : "light" },
    role: (["admin", "user", "guest"] as const)[i % 3],
    nick: i % 4 === 0 ? null : `nick-${i}`,
    createdAt: `2020-01-${String((i % 28) + 1).padStart(2, "0")}T03:04:05.678Z`,
  };
}

async function seedSource(db: Db): Promise<void> {
  // Mix of auto ids and explicit high ids (100, 101) — the copy must
  // preserve both, and the explicit ones exercise the sequence follow
  // (the next auto id after the copy must continue past MAX(id)).
  for (let i = 1; i <= 20; i++) await db.users.insert(userRow(i));
  await db.users.insert({ id: 100, ...userRow(21) });
  await db.users.insert({ id: 101, ...userRow(22) });
  // 25 users total (20 auto + 2 explicit + 3 more auto).
  for (let i = 23; i <= 25; i++) await db.users.insert(userRow(i));
  const users = await db.users.findMany({ orderBy: [{ id: "asc" }] });
  for (let i = 0; i < 10; i++) {
    await db.posts.insert({ title: `Post ${i + 1} about laptops`, authorId: users[i * 2]!.id });
  }
}

async function readAll(db: Db, table: string): Promise<Record<string, unknown>[]> {
  return (await db[table].findMany({ orderBy: [{ id: "asc" }] })) as Record<string, unknown>[];
}

async function assertFullCopy(source: Db, target: Db): Promise<void> {
  // Normalize to schema columns and null-vs-absent first: the comparison
  // is about the data, not about which driver spells a null which way.
  const normalize = (rows: Record<string, unknown>[], table: keyof typeof schema): unknown => {
    const keys = Object.keys(schema[table]);
    return rows.map((r) => {
      const out: Record<string, unknown> = {};
      for (const k of keys) out[k] = r[k] ?? null;
      return out;
    });
  };
  for (const table of ["users", "posts"] as const) {
    const srcRows = await readAll(source, table);
    const tgtRows = await readAll(target, table);
    expect(tgtRows.length).toBe(srcRows.length);
    expect(JSON.stringify(canonicalRowValue(normalize(tgtRows, table)))).toBe(
      JSON.stringify(canonicalRowValue(normalize(srcRows, table))),
    );
  }
  // Foreign keys resolve on the target: every post's author exists.
  const targetUsers = await readAll(target, "users");
  const userIds = new Set(targetUsers.map((u) => u.id));
  for (const post of await readAll(target, "posts")) {
    expect(userIds.has(post.authorId)).toBe(true);
  }
  // The search index came along: Table.insert maintains it per row.
  const hits = (await target.users.search("laptop")) as Array<{ row: Record<string, unknown> }>;
  expect(hits.length).toBeGreaterThan(0);
  expect(hits.some((h) => String(h.row.bio).includes("laptop"))).toBe(true);
}

async function migratePair(sourceDriver: Driver, targetDriver: Driver) {
  const dir = freshDir();
  const source = await openDriver(sourceDriver, dir, "source");
  await seedSource(source);
  const target = await openDriver(targetDriver, dir, "target");
  const report = await migrateDatabase(source, target, schema);
  expect(report.ok).toBe(true);
  expect(report.sourceDriver).toBe(sourceDriver);
  expect(report.targetDriver).toBe(targetDriver);
  expect(report.tables.map((t) => t.table)).toEqual(["users", "posts"]);
  for (const t of report.tables) {
    expect(t.verified).toBe(true);
    expect(t.targetCount).toBe(t.sourceCount);
    expect(t.copied).toBe(t.sourceCount);
  }
  await assertFullCopy(source, target);
  return { source, target, report };
}

describe("db.migrate", () => {
  it("sqlite -> pglite copies everything with no sequence warning", async () => {
    const { report } = await migratePair("sqlite", "pglite");
    expect(report.warnings).toEqual([]);
  });

  it("sqlite -> turso copies everything with no sequence warning", async () => {
    const { report } = await migratePair("sqlite", "turso");
    expect(report.warnings).toEqual([]);
  });

  it("pglite -> sqlite copies everything", async () => {
    await migratePair("pglite", "sqlite");
  });

  it("sqlite -> duckdb copies everything with no sequence warning", async () => {
    const { report } = await migratePair("sqlite", "duckdb");
    expect(report.warnings).toEqual([]);
  });

  it("sqlite -> surrealdb copies everything, nulls included", async () => {
    const { target, report } = await migratePair("sqlite", "surrealdb");
    // The null-nick rows survived as real nulls: the key is present and
    // reads back null, not stripped to NONE and not rejected on write.
    const nullNick = await target.users.findMany({ where: { nick: null } });
    expect(nullNick.length).toBeGreaterThan(0);
    expect("nick" in nullNick[0]!).toBe(true);
    expect(nullNick[0]!.nick).toBeNull();
    expect(report.warnings).toEqual([]);
  });

  it("after copying explicit ids 40-42, the next auto id is 43 on every affected driver", async () => {
    // The sequence limit is gone: Table.insert with an explicit id
    // advances the target's sequence, so a fresh row after the copy
    // continues past MAX(id) instead of restarting at 1.
    for (const targetDriver of ["pglite", "duckdb", "surrealdb"] as const) {
      const dir = freshDir();
      const source = await openDriver("sqlite", dir, "source");
      for (const id of [40, 41, 42]) {
        await source.users.insert({ id, ...userRow(id) });
      }
      const target = await openDriver(targetDriver, dir, "target");
      const report = await migrateDatabase(source, target, schema);
      expect(report.ok).toBe(true);
      expect(report.warnings).toEqual([]);
      const next = await target.users.insert(userRow(43));
      expect(next.id).toBe(43);
      expect(await target.users.count()).toBe(4);
    }
  });

  it("refuses a non-empty target, and force wipes then copies", async () => {
    const dir = freshDir();
    const source = await openDriver("sqlite", dir, "source");
    await seedSource(source);
    const target = await openDriver("sqlite", dir, "target");
    await target.users.insert({ name: "Pre-existing", bio: "do not keep me", age: 99, score: 0, active: true, meta: {}, role: "user", nick: "keep?" });
    await expect(migrateDatabase(source, target, schema)).rejects.toThrow(/not empty.*"users" \(1 row/);
    expect(await target.users.count()).toBe(1);
    // The refusal copied nothing.
    expect(await target.posts.count()).toBe(0);

    const report = await migrateDatabase(source, target, schema, { force: true });
    expect(report.ok).toBe(true);
    expect(report.warnings.some((w) => /force: wiped 1 existing row/.test(w))).toBe(true);
    expect(await target.users.count()).toBe(25);
    expect(await target.users.findFirst({ where: { name: "Pre-existing" } })).toBeNull();
    await assertFullCopy(source, target);
  });

  it("refuses a source holding vector collections before copying anything", async () => {
    const dir = freshDir();
    const source = await openDriver("sqlite", dir, "source");
    await seedSource(source);
    source.vectors.ensureCollection("docs", 3);
    source.vectors.upsert("docs", { id: "a", embedding: [1, 0, 0] });
    const target = await openDriver("turso", dir, "target");
    await expect(migrateDatabase(source, target, schema)).rejects.toThrow(/vector collections/);
    expect(await target.users.count()).toBe(0);
    expect(await target.posts.count()).toBe(0);
  });

  it("refuses to copy a database onto itself", async () => {
    const dir = freshDir();
    const source = await openDriver("sqlite", dir, "source");
    await seedSource(source);
    await expect(migrateDatabase(source, source, schema)).rejects.toThrow(/same database/);
  });

  it("refuses an unknown table in --tables", async () => {
    const dir = freshDir();
    const source = await openDriver("sqlite", dir, "source");
    await seedSource(source);
    const target = await openDriver("sqlite", dir, "target");
    await expect(migrateDatabase(source, target, schema, { tables: ["nope"] })).rejects.toThrow(/unknown table "nope"/);
  });

  it("refuses tables: [] instead of reporting a silent no-op success", async () => {
    const dir = freshDir();
    const source = await openDriver("sqlite", dir, "source");
    await seedSource(source);
    const target = await openDriver("sqlite", dir, "target");
    await expect(migrateDatabase(source, target, schema, { tables: [] })).rejects.toThrow(/tables: \[\]/);
    expect(await target.users.count()).toBe(0);
  });

  it("copies a self-referencing table whose child pk sorts before its parent's", async () => {
    const selfRefSchema = {
      employees: {
        id: col.id(),
        name: col.text(),
        managerId: col.integer().nullable().references("employees.id", { onDelete: "SET NULL" }),
      },
    };
    for (const targetDriver of ["sqlite", "duckdb"] as const) {
      const dir = freshDir();
      const source: Db = createDatabase({ path: join(dir, "s.db"), schema: selfRefSchema, forceNew: true });
      openDbs.push(source);
      await source.employees.insert({ id: 10, name: "Boss", managerId: null });
      await source.employees.insert({ id: 5, name: "Worker", managerId: 10 });
      await source.employees.insert({ id: 7, name: "Mid", managerId: 10 });
      await source.employees.insert({ id: 3, name: "Junior", managerId: 5 });
      const target: Db =
        targetDriver === "sqlite"
          ? createDatabase({ path: join(dir, "t.db"), schema: selfRefSchema, forceNew: true })
          : await createDatabase({ driver: "duckdb", path: join(dir, "t.duckdb"), schema: selfRefSchema, forceNew: true });
      openDbs.push(target);
      const report = await migrateDatabase(source, target, selfRefSchema);
      expect(report.ok).toBe(true);
      const rows = await target.employees.findMany({ orderBy: [{ id: "asc" }] });
      expect(rows).toEqual([
        { id: 3, name: "Junior", managerId: 5 },
        { id: 5, name: "Worker", managerId: 10 },
        { id: 7, name: "Mid", managerId: 10 },
        { id: 10, name: "Boss", managerId: null },
      ]);
    }
  });

  it("verifies pk-less tables as a multiset, not by tied row order", async () => {
    const noPkSchema = {
      items: { code: col.text(), val: col.text(), n: col.integer() },
    };
    for (const targetDriver of ["duckdb", "surrealdb"] as const) {
      for (let trial = 0; trial < 3; trial++) {
        const dir = freshDir();
        const source: Db = createDatabase({ path: join(dir, "s.db"), schema: noPkSchema, forceNew: true });
        openDbs.push(source);
        for (let i = 0; i < 12; i++) await source.items.insert({ code: "X", val: `v${i}`, n: i });
        const target: Db =
          targetDriver === "duckdb"
            ? await createDatabase({ driver: "duckdb", path: join(dir, "t.duckdb"), schema: noPkSchema, forceNew: true })
            : await createDatabase({ driver: "surrealdb", url: "mem://", schema: noPkSchema, forceNew: true });
        openDbs.push(target);
        const report = await migrateDatabase(source, target, noPkSchema, { batchSize: 5 });
        expect(report.ok).toBe(true);
        expect(await target.items.count()).toBe(12);
      }
    }
  });

  it("refuses a force run when the TARGET holds vector collections", async () => {
    const dir = freshDir();
    const source = await openDriver("sqlite", dir, "source");
    await seedSource(source);
    const target = await openDriver("sqlite", dir, "target");
    await target.users.insert({ ...userRow(99), name: "Pre-existing" });
    target.vectors.ensureCollection("docs", 3);
    target.vectors.upsert("docs", { id: "a", embedding: [1, 0, 0] });
    await expect(migrateDatabase(source, target, schema, { force: true })).rejects.toThrow(/vector collections/);
    // The refused run copied nothing and wiped nothing.
    expect(await target.users.count()).toBe(1);
    expect(target.vectors.listCollections().map((c: any) => c.name)).toContain("docs");
  });

  it("a failed force run preserves pre-existing target rows in tables not yet copied", async () => {
    const selfRefSchema = {
      departments: {
        id: col.id(),
        name: col.text(),
      },
      employees: {
        id: col.id(),
        name: col.text(),
        managerId: col.integer().nullable().references("employees.id", { onDelete: "SET NULL" }),
      },
    };
    const dir = freshDir();
    const source: Db = createDatabase({ path: join(dir, "s.db"), schema: selfRefSchema, forceNew: true });
    openDbs.push(source);
    await source.departments.insert({ id: 1, name: "Eng" });
    // A self-referencing cycle (A -> B -> A) cannot be ordered in any
    // way, so the employees copy fails after departments copied. The
    // cycle has to be built in legal steps — the source enforces its own
    // FK, so B starts parentless, A points at B, then B points at A.
    await source.employees.insert({ id: 2, name: "B", managerId: null });
    await source.employees.insert({ id: 1, name: "A", managerId: 2 });
    await source.employees.updateById(2, { managerId: 1 });
    const target: Db = createDatabase({ path: join(dir, "t.db"), schema: selfRefSchema, forceNew: true });
    openDbs.push(target);
    await target.departments.insert({ id: 9, name: "Old dept" });
    await target.employees.insert({ id: 9, name: "Precious", managerId: null });
    await expect(migrateDatabase(source, target, selfRefSchema, { force: true })).rejects.toThrow(/cycle/);
    // departments copied fine (its old row was legitimately replaced)…
    expect(await target.departments.count()).toBe(1);
    expect((await target.departments.findFirst({ where: { id: 1 } }))?.name).toBe("Eng");
    // …but the failed employees table keeps its pre-existing row: the
    // wipe for a table happens inside that table's own transaction, so
    // a failed table rolls its wipe back with it.
    expect(await target.employees.count()).toBe(1);
    expect((await target.employees.findFirst({ where: { id: 9 } }))?.name).toBe("Precious");
  });

  it("a throwing onProgress is a warning, not a failure — sync and async targets", async () => {
    for (const targetDriver of ["sqlite", "turso"] as const) {
      const dir = freshDir();
      const source = await openDriver("sqlite", dir, "source");
      await seedSource(source);
      const target = await openDriver(targetDriver, dir, "target");
      const report = await migrateDatabase(source, target, schema, {
        onProgress: (e) => {
          if (e.phase === "batch") throw new Error("boom from onProgress");
        },
      });
      expect(report.ok).toBe(true);
      expect(report.warnings.some((w) => /onProgress threw/.test(w))).toBe(true);
      expect(await target.users.count()).toBe(25);
      expect(await target.posts.count()).toBe(10);
      await assertFullCopy(source, target);
    }
  });

  it("sync target honors batchSize in its batch accounting", async () => {
    const dir = freshDir();
    const source = await openDriver("sqlite", dir, "source");
    await seedSource(source);
    const target = await openDriver("sqlite", dir, "target");
    const batchEvents: Array<{ table: string; copied: number }> = [];
    const report = await migrateDatabase(source, target, schema, {
      batchSize: 3,
      onProgress: (e) => {
        if (e.phase === "batch") batchEvents.push({ table: e.table, copied: e.copied });
      },
    });
    expect(report.ok).toBe(true);
    const users = report.tables.find((t) => t.table === "users")!;
    const posts = report.tables.find((t) => t.table === "posts")!;
    expect(users.batches).toBe(9); // ceil(25 / 3)
    expect(posts.batches).toBe(4); // ceil(10 / 3)
    expect(batchEvents.filter((e) => e.table === "users").map((e) => e.copied)).toEqual(
      [3, 6, 9, 12, 15, 18, 21, 24, 25],
    );
    expect(batchEvents.filter((e) => e.table === "posts").map((e) => e.copied)).toEqual([3, 6, 9, 10]);
  });

  it("copies a single table when asked", async () => {
    const dir = freshDir();
    const source = await openDriver("sqlite", dir, "source");
    await seedSource(source);
    const target = await openDriver("sqlite", dir, "target");
    const report = await migrateDatabase(source, target, schema, { tables: ["users"] });
    expect(report.ok).toBe(true);
    expect(report.tables.map((t) => t.table)).toEqual(["users"]);
    expect(await target.users.count()).toBe(25);
    expect(await target.posts.count()).toBe(0);
  });

  it("refuses two handles on the same sqlite file, even with force — no wipe", async () => {
    const dir = freshDir();
    const file = join(dir, "app.db");
    // forceNew bypasses the registry cache, so these are two distinct
    // objects on one file — the old object-identity guard could not see it.
    const source: Db = createDatabase({ path: file, schema, forceNew: true });
    openDbs.push(source);
    source.users.insert(userRow(1));
    source.users.insert(userRow(2));
    const target: Db = createDatabase({ path: file, schema, forceNew: true });
    openDbs.push(target);
    await expect(migrateDatabase(source, target, schema, { force: true })).rejects.toThrow(/same location/);
    // The refused run wiped nothing: the source rows survive.
    expect(source.users.count()).toBe(2);
  });

  it("refuses the same location spelled differently (relative vs absolute, file: variants)", async () => {
    const dir = freshDir();
    // sqlite: relative spelling vs absolute spelling of one file.
    const file = join(dir, "app.db");
    const source: Db = createDatabase({ path: relative(process.cwd(), file), schema, forceNew: true });
    openDbs.push(source);
    source.users.insert(userRow(1));
    const target: Db = createDatabase({ path: file, schema, forceNew: true });
    openDbs.push(target);
    await expect(migrateDatabase(source, target, schema, { force: true })).rejects.toThrow(/same location/);
    expect(source.users.count()).toBe(1);

    // turso: `file:./t.db` vs `file:t.db` are the same file.
    const tfile = join(dir, "t.db");
    const tsrc: Db = await createDatabase({ driver: "turso", url: `file:${join(dir, "./t.db")}`, schema, forceNew: true });
    openDbs.push(tsrc);
    await tsrc.users.insert(userRow(1));
    const ttgt: Db = await createDatabase({ driver: "turso", url: `file:${tfile}`, schema, forceNew: true });
    openDbs.push(ttgt);
    await expect(migrateDatabase(tsrc, ttgt, schema, { force: true })).rejects.toThrow(/same location/);
    expect(await tsrc.users.count()).toBe(1);
  });

  it("two in-memory databases are distinct locations, not the same database", async () => {
    const source: Db = createDatabase({ path: ":memory:", schema, forceNew: true });
    openDbs.push(source);
    await seedSource(source);
    const target: Db = createDatabase({ path: ":memory:", schema, forceNew: true });
    openDbs.push(target);
    const report = await migrateDatabase(source, target, schema);
    expect(report.ok).toBe(true);
    expect(await target.users.count()).toBe(25);
  });

  it("registry keys normalize spellings of the same location", () => {
    const cwd = process.cwd();
    expect(registryKeyForOptions({ driver: "pglite", dataDir: "./pgdata" })).toBe(
      registryKeyForOptions({ driver: "pglite", dataDir: join(cwd, "pgdata") }),
    );
    expect(registryKeyForOptions({ driver: "turso", url: "file:./t.db" })).toBe(
      registryKeyForOptions({ driver: "turso", url: "file:t.db" }),
    );
    expect(registryKeyForOptions({ driver: "duckdb", path: "./x.duckdb" })).toBe(
      registryKeyForOptions({ driver: "duckdb", path: join(cwd, "x.duckdb") }),
    );
    expect(registryKeyForOptions({ path: "./app.db" })).toBe(
      registryKeyForOptions({ path: join(cwd, "app.db") }),
    );
    // Cross-driver, same path: still distinct keys.
    expect(registryKeyForOptions({ path: join(cwd, "app.db") })).not.toBe(
      registryKeyForOptions({ driver: "duckdb", path: join(cwd, "app.db") }),
    );
  });
});
