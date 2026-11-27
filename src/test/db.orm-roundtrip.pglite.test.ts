// ORM round-trip verification for the PGlite driver, through the PUBLIC
// ORM surface only (createDatabase / Table / QueryBuilder) — no session or
// adapter internals. One describe block, one in-memory PGlite instance
// (forceNew: true so runs are isolated).
import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { createDatabase, col } from "../types/db";
import type { AsyncTypedDatabase } from "../types/db";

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

type DB = AsyncTypedDatabase<typeof schema>;

describe("ORM round-trip (pglite)", () => {
  let db: DB;

  beforeAll(async () => {
    db = await createDatabase({ driver: "pglite", schema, forceNew: true });
  }, 60000);

  afterAll(async () => {
    await db.close();
  });

  it("(1) inserts 3 users + 1 post referencing a user", async () => {
    const ada = await db.users.insert({ name: "Ada", bio: "writes analytical engines", age: 36, active: true });
    const bob = await db.users.insert({ name: "Bob", bio: "builds laptop computers", age: 41, active: false });
    const cid = await db.users.insert({ name: "Cid", bio: "reads code all day", age: 45, active: true });
    expect(ada.id).toBe(1);
    expect(bob.id).toBe(2);
    expect(cid.id).toBe(3);
    expect(typeof ada.createdAt).toBe("string");

    const post = await db.posts.insert({ title: "Hello Postgres", authorId: ada.id });
    expect(post.id).toBe(1);
    expect(post.authorId).toBe(ada.id);
    expect(await db.users.count()).toBe(3);
    expect(await db.posts.count()).toBe(1);
  }, 60000);

  it("(2) findMany with where + sort + limit, and the same via QueryBuilder", async () => {
    const rows = await db.users.findMany({
      where: { age: { gte: 40 } },
      orderBy: [{ age: "desc" }],
      take: 1,
    });
    expect(rows.length).toBe(1);
    expect(rows[0]!.name).toBe("Cid");
    expect(rows[0]!.age).toBe(45);

    const qb = await db.users.where({ age: { gte: 40 } }).orderBy([{ age: "desc" }]).take(1).all();
    expect(qb.length).toBe(1);
    expect(qb[0]!.name).toBe("Cid");
    expect(qb[0]!.age).toBe(45);
  }, 60000);

  it("(3) findFirst", async () => {
    const first = await db.users.findFirst({ where: { name: "Bob" } });
    expect(first).not.toBeNull();
    expect(first!.name).toBe("Bob");
    expect(first!.age).toBe(41);
    expect(first!.active).toBe(false);
  }, 60000);

  it("(4) update one user's age and confirm", async () => {
    const { changes } = await db.users.update({ where: { name: "Ada" }, data: { age: 37 } });
    expect(changes).toBe(1);
    const again = await db.users.findFirst({ where: { name: "Ada" } });
    expect(again!.age).toBe(37);
  }, 60000);

  it("(5) delete one user and confirm count", async () => {
    const { changes } = await db.users.delete({ where: { name: "Cid" } });
    expect(changes).toBe(1);
    expect(await db.users.count()).toBe(2);
    const gone = await db.users.findFirst({ where: { name: "Cid" } });
    expect(gone).toBeNull();
  }, 60000);

  it("(6) search for a word present in one bio returns that row (tsvector path)", async () => {
    const hits = await db.users.search("laptop");
    expect(hits.length).toBe(1);
    expect(hits[0]!.row.name).toBe("Bob");
    expect(hits[0]!.row.bio).toContain("laptop");
    expect(typeof hits[0]!.rank).toBe("number");
  }, 60000);

  it("(7) transaction commit visible after, rollback absent after", async () => {
    await db.transaction(async (tx) => {
      await tx.users.insert({ name: "Dee", bio: "committed inside tx", age: 25, active: true });
    });
    expect(await db.users.count()).toBe(3);
    const dee = await db.users.findFirst({ where: { name: "Dee" } });
    expect(dee).not.toBeNull();
    expect(dee!.age).toBe(25);

    await expect(
      db.transaction(async (tx) => {
        await tx.users.insert({ name: "Eli", bio: "rolled back", age: 30, active: true });
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await db.users.count()).toBe(3);
    const eli = await db.users.findFirst({ where: { name: "Eli" } });
    expect(eli).toBeNull();
  }, 60000);
});

describe("ORM round-trip (pglite) explicit ids and row shape", () => {
  it("an explicit-id insert advances the identity sequence; findMany returns only schema columns", async () => {
    const fresh: DB = await createDatabase({ driver: "pglite", schema, forceNew: true });
    try {
      // Gap 1: Table.insert used to bypass the session's identity sync,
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
      const third = await fresh.users.insert({ name: "Third", bio: "still following", age: 32, active: false });
      expect(third.id).toBe(42);

      // Gap 2: findMany used to leak the generated __yatta_tsv search
      // column into returned rows (SELECT *), which then failed an
      // insert on another driver as "no such column".
      const rows = await fresh.users.findMany({ orderBy: [{ id: "asc" }] });
      expect(rows).toHaveLength(3);
      for (const row of rows) {
        expect(Object.keys(row).sort()).toEqual(["active", "age", "bio", "createdAt", "id", "name"]);
      }
      expect("__yatta_tsv" in explicit).toBe(false);
      expect("__yatta_tsv" in next).toBe(false);
      // A leaked column fed back into an insert must not fail: the row
      // round-trips through insert as-is.
      const copy = await fresh.users.insert({ ...rows[0]!, id: 100, name: "Copy" });
      expect(copy.id).toBe(100);
      expect(await fresh.users.count()).toBe(4);
    } finally {
      await fresh.close();
    }
  }, 60000);
});

describe("ORM round-trip (pglite) insertMany", () => {
  it("insertMany inserts rows through the ORM", async () => {
    const fresh: DB = await createDatabase({ driver: "pglite", schema, forceNew: true });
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

describe("ORM round-trip (pglite) pk update advances the sequence", () => {
  it("updateById / Table.update moving a pk advances the identity sequence; a 0-row update does not", async () => {
    const fresh: DB = await createDatabase({ driver: "pglite", schema, forceNew: true });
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
    const fresh: DB = await createDatabase({ driver: "pglite", schema, forceNew: true });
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
    const fresh: DB = await createDatabase({ driver: "pglite", schema, forceNew: true });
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
    const fresh: DB = await createDatabase({ driver: "pglite", schema, forceNew: true });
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
      // Sequences are non-transactional by design (Postgres semantics):
      // the setval AND the consumed 101 both survive the rollback, so
      // the next auto id is 102, not 4. That only leaves a gap — the
      // sequence never rewinds below a committed id, so no collision.
      expect((await fresh.users.insert({ name: "After", bio: "a", age: 24, active: true })).id).toBe(102);
    } finally {
      await fresh.close();
    }
  }, 60000);
});
