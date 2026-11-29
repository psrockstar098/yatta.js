// Public-ORM round-trip verification for the DuckDB adapter (Phase 2).
//
// Exercises ONLY the public ORM surface (createDatabase / Table /
// QueryBuilder) against the async embedded DuckDB driver. Deliberately
// does NOT test FK cascade, nested transactions, savepoints, or
// backup/restore: DuckDB has no SAVEPOINT and a failed statement aborts
// the whole transaction (documented limits), and an in-memory database
// cannot be backed up.
import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { createDatabase, col } from "../types/db";

const schema = {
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

type DB = Awaited<ReturnType<typeof createDatabase<typeof schema>>>;

let db: DB;
let adaId: number;
let bobId: number;
let cidId: number;

describe("DuckDB ORM round-trip (public surface)", () => {
  beforeAll(async () => {
    db = await createDatabase({ driver: "duckdb", path: ":memory:", schema, forceNew: true });
  }, 60_000);

  afterAll(async () => {
    await db.close();
  }, 60_000);

  it("(1) inserts 3 users + 1 post referencing a user", async () => {
    const ada = await db.users.insert({ name: "Ada", bio: "writes analytical engines", age: 36, active: true });
    const bob = await db.users.insert({ name: "Bob", bio: "builds laptop computers", age: 41, active: false });
    const cid = await db.users.insert({ name: "Cid", bio: "reads code", age: 25, active: true });
    adaId = ada.id;
    bobId = bob.id;
    cidId = cid.id;
    expect(ada.id).toBe(1);
    expect(bob.id).toBe(2);
    expect(cid.id).toBe(3);
    expect(typeof ada.createdAt).toBe("string");

    const post = await db.posts.insert({ title: "hello duckdb", authorId: ada.id });
    expect(post.id).toBe(1);
    expect(post.authorId).toBe(ada.id);

    expect(await db.users.count()).toBe(3);
    expect(await db.posts.count()).toBe(1);
  }, 60_000);

  it("(2) findMany with where + sort + limit, and the same via QueryBuilder", async () => {
    const rows = await db.users.findMany({
      where: { age: { gte: 40 } },
      orderBy: [{ age: "desc" }],
      take: 1,
    });
    expect(rows.map((r) => r.name)).toEqual(["Bob"]);
    expect(rows[0]!.age).toBe(41);

    const qbRows = await db.users
      .where({ age: { gte: 40 } })
      .orderBy([{ age: "desc" }])
      .take(1)
      .all();
    expect(qbRows.map((r) => r.name)).toEqual(["Bob"]);
    expect(qbRows[0]!.id).toBe(bobId);
  }, 60_000);

  it("(3) findFirst returns the matching row", async () => {
    const ada = await db.users.findFirst({ where: { name: "Ada" } });
    expect(ada).not.toBeNull();
    expect(ada!.id).toBe(adaId);
    expect(ada!.age).toBe(36);
    expect(ada!.bio).toBe("writes analytical engines");

    const none = await db.users.findFirst({ where: { name: "Nobody" } });
    expect(none).toBeNull();
  }, 60_000);

  it("(4) update one user's age and confirm", async () => {
    const res = await db.users.update({ where: { id: adaId }, data: { age: 37 } });
    expect(res.changes).toBe(1);
    const ada = await db.users.findFirst({ where: { id: adaId } });
    expect(ada!.age).toBe(37);
    // Other rows untouched.
    expect((await db.users.findFirst({ where: { id: bobId } }))!.age).toBe(41);
  }, 60_000);

  it("(5) delete one user and confirm count", async () => {
    // Cid has no post, so no FK cascade is involved here.
    const res = await db.users.delete({ where: { id: cidId } });
    expect(res.changes).toBe(1);
    expect(await db.users.count()).toBe(2);
    expect(await db.users.findFirst({ where: { id: cidId } })).toBeNull();
    // Ada's post is untouched.
    expect(await db.posts.count()).toBe(1);
  }, 60_000);

  it("(6) search finds the word present in one bio", async () => {
    const hits = await db.users.search("laptop");
    expect(hits.length).toBe(1);
    expect(hits[0]!.row.name).toBe("Bob");
    expect(hits[0]!.row.bio).toBe("builds laptop computers");
    expect(typeof hits[0]!.rank).toBe("number");

    const none = await db.users.search("zebraquux");
    expect(none).toEqual([]);
  }, 60_000);

  it("(7a) transaction commit: insert inside tx is visible after", async () => {
    await db.transaction(async (tx) => {
      await tx.users.insert({ name: "Dee", bio: "tests transactions", age: 30, active: true });
    });
    expect(await db.users.count()).toBe(3);
    const dee = await db.users.findFirst({ where: { name: "Dee" } });
    expect(dee).not.toBeNull();
    expect(dee!.age).toBe(30);
  }, 60_000);

  it("(7b) transaction rollback: throw inside tx leaves the row absent", async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.users.insert({ name: "Eli", bio: "never lands", age: 28, active: true });
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await db.users.count()).toBe(3);
    expect(await db.users.findFirst({ where: { name: "Eli" } })).toBeNull();
  }, 60_000);
});

describe("DuckDB ORM round-trip (public surface) explicit ids", () => {
  it("an explicit-id insert advances the sequence; the next auto id continues past it", async () => {
    const fresh: DB = await createDatabase({ driver: "duckdb", path: ":memory:", schema, forceNew: true });
    try {
      // Gap 1: Table.insert used to bypass the session's sequence sync,
      // so the next auto id restarted at 1 after an explicit id.
      const explicit = await fresh.users.insert({
        id: 40,
        name: "Explicit",
        bio: "id set by hand",
        age: 30,
        active: true,
      });
      expect(explicit.id).toBe(40);
      const next = await fresh.users.insert({ name: "Next", bio: "auto id follows", age: 31, active: true });
      expect(next.id).toBe(41);
      // An explicit id below the current max must not rewind the sequence.
      await fresh.users.insert({ id: 5, name: "Backfill", bio: "low id, late arrival", age: 32, active: false });
      const after = await fresh.users.insert({ name: "After", bio: "still past the max", age: 33, active: true });
      expect(after.id).toBe(42);
    } finally {
      await fresh.close();
    }
  }, 60000);

  it("an explicit id of 0 or negative on an empty table succeeds instead of throwing a setval error", async () => {
    const fresh: DB = await createDatabase({ driver: "duckdb", path: ":memory:", schema, forceNew: true });
    try {
      // The sequence's MINVALUE is 1, so setval(seq, MAX(id)) threw when
      // MAX(id) was 0 (or negative) — the sync must clamp to 1.
      const zero = await fresh.users.insert({ id: 0, name: "Zero", bio: "id zero", age: 20, active: true });
      expect(zero.id).toBe(0);
      // setval(seq, 1) makes the next auto id 2 (setval sets the last
      // value, as on PGlite): 1 is skipped, never collided with.
      const next = await fresh.users.insert({ name: "Next", bio: "auto id follows", age: 21, active: true });
      expect(next.id).toBe(2);
    } finally {
      await fresh.close();
    }
  }, 60000);

  it("an explicit negative id on an empty table succeeds and the next auto id follows the clamp", async () => {
    const fresh: DB = await createDatabase({ driver: "duckdb", path: ":memory:", schema, forceNew: true });
    try {
      const neg = await fresh.users.insert({ id: -3, name: "Neg", bio: "id minus three", age: 20, active: true });
      expect(neg.id).toBe(-3);
      const next = await fresh.users.insert({ name: "Next", bio: "auto id follows", age: 21, active: true });
      expect(next.id).toBe(2);
    } finally {
      await fresh.close();
    }
  }, 60000);
});

describe("DuckDB ORM round-trip (public surface) insertMany", () => {
  it("insertMany inserts rows through the ORM", async () => {
    const fresh: DB = await createDatabase({ driver: "duckdb", path: ":memory:", schema, forceNew: true });
    try {
      const rows = await fresh.users.insertMany([
        { name: "Bulk1", bio: "one", age: 20, active: true },
        { name: "Bulk2", bio: "two", age: 21, active: false },
        { name: "Bulk3", bio: "three", age: 22, active: true },
      ]);
      expect(rows.map((r) => r.name)).toEqual(["Bulk1", "Bulk2", "Bulk3"]);
      expect(await fresh.users.count()).toBe(3);
      expect((await fresh.users.findFirst({ where: { name: "Bulk2" } }))?.age).toBe(21);
    } finally {
      await fresh.close();
    }
  }, 60000);
});

describe("DuckDB ORM round-trip (public surface) pk update advances the sequence", () => {
  it("updateById / Table.update moving a pk advances the sequence; a 0-row update does not", async () => {
    const fresh: DB = await createDatabase({ driver: "duckdb", path: ":memory:", schema, forceNew: true });
    try {
      await fresh.users.insert({ name: "A", bio: "a", age: 20, active: true });
      await fresh.users.insert({ name: "B", bio: "b", age: 21, active: true });
      await fresh.users.insert({ name: "C", bio: "c", age: 22, active: true });
      // updateById moves the pk: the next auto id must follow the moved pk.
      const moved = await fresh.users.updateById(1, { id: 100 });
      expect(moved!.id).toBe(100);
      expect((await fresh.users.insert({ name: "D", bio: "d", age: 23, active: true })).id).toBe(101);
      // Same via Table.update.
      const { changes } = await fresh.users.update({ where: { id: 2 }, data: { id: 200 } });
      expect(changes).toBe(1);
      expect((await fresh.users.insert({ name: "E", bio: "e", age: 24, active: true })).id).toBe(201);
      // A low backfill must not rewind the sequence.
      await fresh.users.updateById(200, { id: 5 });
      expect((await fresh.users.insert({ name: "F", bio: "f", age: 25, active: true })).id).toBe(202);
      // A non-pk update leaves the sequence alone.
      await fresh.users.update({ where: { id: 5 }, data: { name: "Renamed" } });
      expect((await fresh.users.insert({ name: "G", bio: "g", age: 26, active: true })).id).toBe(203);
      // Moving a pk onto its own current value leaves the sequence alone.
      await fresh.users.updateById(101, { id: 101 });
      expect((await fresh.users.insert({ name: "H", bio: "h", age: 27, active: true })).id).toBe(204);
      // An update matching 0 rows must not advance the sequence.
      const none = await fresh.users.update({ where: { id: 9999 }, data: { id: 500 } });
      expect(none.changes).toBe(0);
      expect((await fresh.users.insert({ name: "I", bio: "i", age: 28, active: true })).id).toBe(205);
    } finally {
      await fresh.close();
    }
  }, 60000);

  it("session upsert's update branch moving a pk advances the sequence", async () => {
    const fresh: DB = await createDatabase({ driver: "duckdb", path: ":memory:", schema, forceNew: true });
    try {
      await fresh.users.insert({ name: "Ada", bio: "a", age: 20, active: true });
      const updated = await (fresh as any).session.upsert("users", schema.users, {
        where: { name: "Ada" },
        conflictColumns: [],
        createRow: { name: "Ada", bio: "a", age: 20, active: true },
        updateRow: { id: 500 },
      });
      expect(updated.id).toBe(500);
      expect((await fresh.users.insert({ name: "Next", bio: "n", age: 21, active: true })).id).toBe(501);
    } finally {
      await fresh.close();
    }
  }, 60000);

  it("delayed collision: auto-inserts past a moved pk all succeed", async () => {
    const fresh: DB = await createDatabase({ driver: "duckdb", path: ":memory:", schema, forceNew: true });
    try {
      await fresh.users.insert({ name: "A", bio: "a", age: 20, active: true });
      await fresh.users.updateById(1, { id: 100 });
      for (let i = 0; i < 100; i++) {
        await fresh.users.insert({ name: `u${i}`, bio: "bulk", age: 20, active: true });
      }
      expect(await fresh.users.count()).toBe(101);
      const last = await fresh.users.findFirst({ orderBy: [{ id: "desc" }] });
      expect(last!.id).toBe(200);
    } finally {
      await fresh.close();
    }
  }, 120000);

  it("pk move inside a rolled-back transaction: rows roll back, the sequence does not", async () => {
    const fresh: DB = await createDatabase({ driver: "duckdb", path: ":memory:", schema, forceNew: true });
    try {
      await fresh.users.insert({ name: "A", bio: "a", age: 20, active: true });
      await fresh.users.insert({ name: "B", bio: "b", age: 21, active: true });
      await fresh.users.insert({ name: "C", bio: "c", age: 22, active: true });
      await expect(
        fresh.transaction(async (tx) => {
          await tx.users.updateById(1, { id: 100 });
          // The sync ran inside the tx: the next auto id is already 101.
          const inside = await tx.users.insert({ name: "Inside", bio: "i", age: 23, active: true });
          expect(inside.id).toBe(101);
          throw new Error("rollback-please");
        }),
      ).rejects.toThrow("rollback-please");
      // Rows roll back: id 1 is back, the in-tx row is gone.
      const ids = (await fresh.users.findMany({ orderBy: [{ id: "asc" }] })).map((r) => r.id);
      expect(ids).toEqual([1, 2, 3]);
      // DuckDB sequences are non-transactional, like Postgres: the
      // setval AND the consumed 101 both survive the rollback, so the
      // next auto id is 102, not 4. That only leaves a gap — the
      // sequence never rewinds below a committed id, so no collision.
      expect((await fresh.users.insert({ name: "After", bio: "a", age: 24, active: true })).id).toBe(102);
    } finally {
      await fresh.close();
    }
  }, 60000);
});
