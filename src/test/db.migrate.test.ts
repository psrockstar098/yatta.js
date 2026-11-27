// Cross-adapter migration through the PUBLIC surface: copy a seeded source
// database to an empty target on another driver and prove the data arrives
// intact — counts, full-row equality, foreign keys, and search.
// Real backends only, never mocks. PGlite opens are slow (~6s), so the
// suite keeps the row counts small (25 users, 10 posts) and reuses one
// schema + seed for every pair.
import { describe, it, expect, afterEach } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createDatabase,
  col,
  canonicalRowValue,
  migrateDatabase,
} from "../types/db";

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
});
