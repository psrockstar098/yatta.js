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

  it("a failed force run restores the target's pre-existing rows, including tables already copied", async () => {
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
    // The wipe ran before any copying, so both tables lost their old
    // rows up front — the undo log puts them back: the failed run
    // leaves the target as it was, not half-migrated.
    expect(await target.departments.count()).toBe(1);
    expect((await target.departments.findFirst({ where: { id: 9 } }))?.name).toBe("Old dept");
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

  it("refuses a sqlite->turso pair on the same file, even with force — no wipe (#1)", async () => {
    const dir = freshDir();
    const file = join(dir, "app.db");
    const source: Db = createDatabase({ path: file, schema, forceNew: true });
    openDbs.push(source);
    source.users.insert(userRow(1));
    source.users.insert(userRow(2));
    await source.posts.insert({ title: "Post 1", authorId: 1 });
    // Same file through the turso driver: a different registry key and a
    // different driver, but the same store — the old same-driver gate
    // could not see it, and force:true used to wipe the source's rows.
    const target: Db = await createDatabase({ driver: "turso", url: `file:${file}`, schema, forceNew: true });
    openDbs.push(target);
    await expect(migrateDatabase(source, target, schema, { force: true })).rejects.toThrow(/same location/);
    // The refused run wiped nothing: the source rows survive.
    expect(source.users.count()).toBe(2);
    expect(await source.posts.count()).toBe(1);
  });

  it("force with a RESTRICT foreign key copies instead of throwing on the parent wipe (#2a)", async () => {
    const restrictSchema = {
      users: schema.users,
      posts: {
        id: col.id(),
        title: col.text().searchable(),
        authorId: col.integer().references("users.id", { onDelete: "RESTRICT" }),
      },
    };
    const dir = freshDir();
    const source = await openDriver("sqlite", dir, "source");
    await seedSource(source);
    const target: Db = createDatabase({ path: join(dir, "target.db"), schema: restrictSchema, forceNew: true });
    openDbs.push(target);
    await target.users.insert({ ...userRow(99), name: "Pre-existing" });
    await target.posts.insert({ title: "Old post", authorId: 1 });
    // Parents-first wiping used to DELETE the users while the posts
    // still referenced them, so RESTRICT threw. The wipe now runs
    // children-first, so the copy succeeds.
    const report = await migrateDatabase(source, target, restrictSchema, { force: true });
    expect(report.ok).toBe(true);
    expect(await target.users.count()).toBe(25);
    expect(await target.posts.count()).toBe(10);
    await assertFullCopy(source, target);
  });

  it("force with tables:['users'] refuses instead of silently wiping the unselected CASCADE child (#2b)", async () => {
    const dir = freshDir();
    const source = await openDriver("sqlite", dir, "source");
    await seedSource(source);
    const target = await openDriver("sqlite", dir, "target");
    await target.users.insert({ ...userRow(99), name: "Pre-existing" });
    await target.posts.insert({ title: "Old post", authorId: 1 });
    // posts is outside this run and CASCADE-references users: wiping
    // users would cascade-delete it. Refuse loudly instead.
    await expect(
      migrateDatabase(source, target, schema, { force: true, tables: ["users"] }),
    ).rejects.toThrow(/not in this run/);
    // The refused run wiped nothing and copied nothing.
    expect(await target.users.count()).toBe(1);
    expect(await target.posts.count()).toBe(1);
    expect((await target.posts.findFirst({ where: { id: 1 } }))?.title).toBe("Old post");
  });

  it("force to duckdb with foreign keys copies instead of throwing in the wipe (#2c)", async () => {
    const dir = freshDir();
    const source = await openDriver("sqlite", dir, "source");
    await seedSource(source);
    const target = await openDriver("duckdb", dir, "target");
    await target.users.insert({ ...userRow(99), name: "Pre-existing" });
    await target.posts.insert({ title: "Old post", authorId: 1 });
    // The wipe used to run inside the copy transaction, where DuckDB's
    // emulated delete cannot run — it threw a Constraint Error. The
    // wipe now runs outside any transaction on emulated drivers.
    const report = await migrateDatabase(source, target, schema, { force: true });
    expect(report.ok).toBe(true);
    expect(await target.users.count()).toBe(25);
    expect(await target.posts.count()).toBe(10);
    await assertFullCopy(source, target);
  });

  it("a 300-row copy issues O(1) identity syncs per table, not one per row (#10)", async () => {
    const dir = freshDir();
    const source = await openDriver("sqlite", dir, "source");
    for (let i = 1; i <= 300; i++) await source.users.insert(userRow(i));
    const users = await source.users.findMany({ orderBy: [{ id: "asc" }] });
    for (let i = 0; i < 10; i++) {
      await source.posts.insert({ title: `Post ${i + 1}`, authorId: users[i]!.id });
    }
    // debug:true logs every DuckDB statement through console.log; the
    // identity sync is the only statement containing setval.
    const target: Db = await createDatabase({
      driver: "duckdb",
      path: join(dir, "target.duckdb"),
      schema,
      forceNew: true,
      debug: true,
    });
    openDbs.push(target);
    const setvals: string[] = [];
    const origLog = console.log;
    console.log = (...args: unknown[]) => {
      if (/setval/i.test(args.map(String).join(" "))) setvals.push(args.map(String).join(" "));
    };
    try {
      const report = await migrateDatabase(source, target, schema);
      expect(report.ok).toBe(true);
    } finally {
      console.log = origLog;
    }
    // One sync per table (users, posts) — before the fix this was 310
    // (one per copied row).
    expect(setvals.length).toBeLessThanOrEqual(2);
    expect(await target.users.count()).toBe(300);
    expect(await target.posts.count()).toBe(10);
    // The sequence still follows the copy: the next auto id continues
    // past MAX(id).
    const next = await target.users.insert(userRow(301));
    expect(next.id).toBe(301);
  });

  it("a failed force run restores the target's pre-existing rows (undo log, #L1)", async () => {
    const undoSchema = {
      users: {
        id: col.id(),
        name: col.text(),
      },
      posts: {
        id: col.id(),
        title: col.text(),
        authorId: col.integer().references("users.id", { onDelete: "CASCADE" }),
      },
      employees: {
        id: col.id(),
        name: col.text(),
        managerId: col.integer().nullable().references("employees.id", { onDelete: "SET NULL" }),
      },
    };
    const dir = freshDir();
    const source: Db = createDatabase({ path: join(dir, "s.db"), schema: undoSchema, forceNew: true });
    openDbs.push(source);
    await source.users.insert({ id: 1, name: "Alice" });
    await source.posts.insert({ id: 1, title: "Hello", authorId: 1 });
    // A self-referencing cycle (A -> B -> A) cannot be ordered, so the
    // employees copy fails after users and posts copied. employees is
    // last in migration order (users, posts, employees).
    await source.employees.insert({ id: 2, name: "B", managerId: null });
    await source.employees.insert({ id: 1, name: "A", managerId: 2 });
    await source.employees.updateById(2, { managerId: 1 });
    const target: Db = await createDatabase({ driver: "duckdb", path: join(dir, "t.duckdb"), schema: undoSchema, forceNew: true });
    openDbs.push(target);
    await target.users.insert({ id: 9, name: "Old user" });
    await target.posts.insert({ id: 9, title: "Old post", authorId: 9 });
    await expect(migrateDatabase(source, target, undoSchema, { force: true })).rejects.toThrow(/cycle/);
    // The failed run restores the pre-existing rows instead of leaving
    // the copied rows (or an empty target) behind.
    expect(await target.users.count()).toBe(1);
    expect((await target.users.findFirst({ where: { id: 9 } }))?.name).toBe("Old user");
    expect(await target.posts.count()).toBe(1);
    expect((await target.posts.findFirst({ where: { id: 9 } }))?.title).toBe("Old post");
    expect(await target.employees.count()).toBe(0);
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
