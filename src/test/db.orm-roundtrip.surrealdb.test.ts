// ORM round-trip through the PUBLIC ORM surface on SurrealDB (mem://).
//
// Exercises Table/QueryBuilder over the session path (compilerSql: false):
// insert, findMany (where + sort + limit), QueryBuilder, findFirst, update,
// delete, count, BM25 search, transaction commit + rollback.
import { describe, it, expect, afterEach } from "bun:test";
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

describe("SurrealDB ORM round-trip (public surface)", () => {
  it("insert -> findMany/QueryBuilder -> findFirst -> update -> delete -> search -> tx commit/rollback", async () => {
    const db = await createDatabase({ driver: "surrealdb", url: "mem://", schema, forceNew: true });
    try {
      // (1) insert 3 users + 1 post referencing a user
      const ada = await db.users.insert({ name: "Ada", bio: "writes code", age: 36, active: true });
      const bob = await db.users.insert({ name: "Bob", bio: "builds laptop computers", age: 41, active: false });
      const cid = await db.users.insert({ name: "Cid", bio: "writes tests", age: 20, active: true });
      expect(ada.id).toBe(1);
      expect(bob.id).toBe(2);
      expect(cid.id).toBe(3);
      expect(typeof ada.createdAt).toBe("string");
      expect(Number.isNaN(Date.parse(ada.createdAt as string))).toBe(false);

      const post = await db.posts.insert({ title: "Hello Surreal", authorId: ada.id });
      expect(post.id).toBe(1);
      expect(post.authorId).toBe(ada.id);
      expect(await db.users.count()).toBe(3);
      expect(await db.posts.count()).toBe(1);

      // (2) findMany with where filter + sort + limit, and the same via QueryBuilder
      const older = await db.users.findMany({
        where: { age: { gte: 40 } },
        orderBy: [{ age: "desc" }],
        take: 1,
      });
      expect(older.map((r) => r.name)).toEqual(["Bob"]);

      const olderQb = await db.users
        .where({ age: { gte: 40 } })
        .orderBy([{ age: "desc" }])
        .take(1)
        .all();
      expect(olderQb.map((r) => r.name)).toEqual(["Bob"]);

      // (3) findFirst
      const first = await db.users.findFirst({ where: { age: { gte: 40 } }, orderBy: [{ age: "asc" }] });
      expect(first?.name).toBe("Bob");
      expect(await db.users.findFirst({ where: { name: "Nobody" } })).toBeNull();

      // (4) update one user's age and confirm
      const upd = await db.users.update({ where: { name: "Ada" }, data: { age: 37 } });
      expect(upd.changes).toBe(1);
      const adaAfter = await db.users.findFirst({ where: { name: "Ada" } });
      expect(adaAfter?.age).toBe(37);

      // (5) delete one user and confirm count
      const del = await db.users.delete({ where: { name: "Cid" } });
      expect(del.changes).toBe(1);
      expect(await db.users.count()).toBe(2);
      expect(await db.users.count({ active: true })).toBe(1);

      // (6) search for a word present in one bio and confirm that row is returned
      const hits = await db.users.search("laptop");
      expect(hits.length).toBe(1);
      expect(hits[0]!.row.name).toBe("Bob");
      expect(typeof hits[0]!.rank).toBe("number");
      expect(hits[0]!.rank).toBeLessThan(0);
      expect(await db.users.search("nonexistentwordxyz")).toEqual([]);

      // (7a) transaction commit: insert inside tx, visible after
      await db.transaction(async (tx) => {
        await tx.users.insert({ name: "Dee", bio: "joins late", age: 28, active: true });
        expect(await tx.users.count()).toBe(3);
        // At ORM level `db` inside fn is the same proxy bound to the
        // transaction session (engine.ts: sessionOverride), so it sees
        // the tx's writes too — 3, not 2. Proven identical on SQLite.
        // "Not visible outside" is covered by (7b): the rolled-back row
        // is absent after the transaction ends.
        expect(await db.users.count()).toBe(3);
      });
      expect(await db.users.count()).toBe(3);
      expect((await db.users.findFirst({ where: { name: "Dee" } }))?.age).toBe(28);

      // (7b) transaction rollback: throw inside tx, row absent after
      await expect(
        db.transaction(async (tx) => {
          await tx.users.insert({ name: "Eve", bio: "never lands", age: 33, active: true });
          throw new Error("boom");
        }),
      ).rejects.toThrow("boom");
      expect(await db.users.count()).toBe(3);
      expect(await db.users.findFirst({ where: { name: "Eve" } })).toBeNull();
    } finally {
      await db.close();
    }
  }, 60000);
});

describe("SurrealDB ORM round-trip (public surface) insertMany", () => {
  it("insertMany inserts rows through the ORM", async () => {
    const fresh = await createDatabase({ driver: "surrealdb", url: "mem://", schema, forceNew: true });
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

const nullableSchema = {
  users: {
    id: col.id(),
    name: col.text().searchable(),
    nick: col.text().nullable(),
    age: col.integer(),
  },
};

describe("SurrealDB ORM round-trip: explicit ids and explicit nulls", () => {
  it("an explicit-id insert advances the sequence; explicit nulls round-trip as null", async () => {
    const db = await createDatabase({ driver: "surrealdb", url: "mem://", schema: nullableSchema, forceNew: true });
    try {
      // Gap 1: sequence::nextval never advanced past explicit ids, so
      // the next auto id restarted at 1 after an explicit insert.
      for (const id of [40, 41, 42]) {
        const row = await db.users.insert({ id, name: `User ${id}`, nick: null, age: 20 + id });
        expect(row.id).toBe(id);
      }
      const next = await db.users.insert({ name: "Next", nick: "next", age: 30 });
      expect(next.id).toBe(43);

      // Gap 3: an explicit null for a nullable column used to fail with
      // "Expected none | string but found NULL".
      const rows = await db.users.findMany({ orderBy: [{ id: "asc" }] });
      expect(rows).toHaveLength(4);
      for (const row of rows.slice(0, 3)) {
        expect("nick" in row).toBe(true);
        expect(row.nick).toBeNull();
      }
      expect(rows[3]!.nick).toBe("next");
      // Nulls are findable, and an update to null works too.
      const nullNick = await db.users.findMany({ where: { nick: null } });
      expect(nullNick.map((r) => r.id)).toEqual([40, 41, 42]);
      await db.users.update({ where: { id: 43 }, data: { nick: null } });
      expect((await db.users.findFirst({ where: { id: 43 } }))?.nick).toBeNull();
      expect((await db.users.findMany({ where: { nick: null } })).length).toBe(4);
    } finally {
      await db.close();
    }
  }, 60000);
});

describe("SurrealDB ORM round-trip: pk update is refused", () => {
  it("updateById / Table.update moving a pk throws and leaves rows and sequence alone", async () => {
    const db = await createDatabase({ driver: "surrealdb", url: "mem://", schema, forceNew: true });
    try {
      await db.users.insert({ name: "Ada", bio: "writes code", age: 36, active: true });
      await db.users.insert({ name: "Bob", bio: "builds laptops", age: 41, active: false });
      await db.users.insert({ name: "Cid", bio: "writes tests", age: 20, active: true });
      // A SurrealDB record id is immutable: the session refuses a pk
      // change before any write, so the sequence gap cannot occur here.
      await expect(db.users.updateById(1, { id: 100 })).rejects.toThrow(/Cannot update the primary key/);
      await expect(db.users.update({ where: { id: 2 }, data: { id: 200 } })).rejects.toThrow(
        /Cannot update the primary key/,
      );
      expect(await db.users.count()).toBe(3);
      expect((await db.users.findFirst({ where: { id: 1 } }))?.name).toBe("Ada");
      expect((await db.users.findFirst({ where: { id: 2 } }))?.name).toBe("Bob");
      // The sequence is untouched: the next auto id is still 4.
      const next = await db.users.insert({ name: "Dee", bio: "fourth", age: 25, active: true });
      expect(next.id).toBe(4);
      // A non-pk update still works.
      await db.users.update({ where: { id: 1 }, data: { name: "Renamed" } });
      expect((await db.users.findFirst({ where: { id: 1 } }))?.name).toBe("Renamed");
    } finally {
      await db.close();
    }
  }, 60000);
});

// ── 1.0.7 DB fix round (F4) ──────────────────────────────────────────────
describe("SurrealDB ORM round-trip: syncSchema adds columns to a populated table (V5#3)", () => {
  it("a new non-nullable column with a default does not throw, and old rows read the default", async () => {
    const db = await createDatabase({ driver: "surrealdb", url: "mem://", schema, forceNew: true });
    try {
      await db.users.insert({ name: "Ada", bio: "writes code", age: 36, active: true });
      await db.users.insert({ name: "Bob", bio: "builds laptops", age: 41, active: false });

      // Evolve the schema behind the ORM's back, the way a reopened
      // database with a newer schema does: the adapter is the same one
      // the ORM writes through (reached via the proxy).
      const evolved = {
        users: {
          ...schema.users,
          level: col.text().default("basic"),
          tag: col.text().nullable().default("none"),
        },
        posts: schema.posts,
      };
      const adapter = (db as any).adapter;
      await adapter.syncSchema(evolved as any);

      // Old rows read the default (SQLite parity: SQLite backfills a
      // new column with its default on ALTER TABLE ADD COLUMN).
      const oldRows = await adapter.find("users", evolved.users as any, {
        orderBy: [{ id: "asc" }] as any,
      });
      expect(oldRows.map((r: any) => r.level)).toEqual(["basic", "basic"]);
      expect(oldRows.map((r: any) => r.tag)).toEqual(["none", "none"]);

      // A fresh row gets the default too, through the ORM path.
      await db.users.insert({ name: "Cid", bio: "writes tests", age: 20, active: true });
      const fresh = await adapter.find("users", evolved.users as any, {
        where: { name: "Cid" } as any,
      });
      expect(fresh[0]!.level).toBe("basic");
      expect(fresh[0]!.tag).toBe("none");

      // Re-running the same evolved schema is a no-op.
      await adapter.syncSchema(evolved as any);
      expect(await db.users.count()).toBe(3);
    } finally {
      await db.close();
    }
  }, 60000);
});

describe("SurrealDB ORM round-trip: take -1 / limit -1 is unlimited (V5#6)", () => {
  it("findMany({take:-1}) and search({limit:-1}) return all matches, like the other drivers", async () => {
    const db = await createDatabase({ driver: "surrealdb", url: "mem://", schema, forceNew: true });
    try {
      await db.users.insert({ name: "Ada", bio: "writes code", age: 36, active: true });
      await db.users.insert({ name: "Bob", bio: "builds laptop computers", age: 41, active: false });
      await db.users.insert({ name: "Cid", bio: "writes tests", age: 20, active: true });

      expect((await db.users.findMany({ take: -1 })).length).toBe(3);
      expect((await db.users.findMany({ skip: 1, take: -1 })).length).toBe(2);
      expect((await db.users.findMany({ skip: 1, take: -1 })).map((r) => r.name)).toEqual([
        "Bob",
        "Cid",
      ]);

      const hits = await db.users.search("writes", { limit: -1 });
      expect(hits.map((h) => h.row.name).sort()).toEqual(["Ada", "Cid"]);

      // Other negatives are still refused (by Table.rowCount, which
      // throws synchronously, before the session ever sees them).
      expect(() => db.users.findMany({ take: -2 })).toThrow(/must be an integer of 0 or more/);
      expect(() => db.users.search("writes", { limit: -2 })).toThrow(/must be an integer of 0 or more/);
    } finally {
      await db.close();
    }
  }, 60000);

  it("search where still filters before limit (no #6 two-phase bug here)", async () => {
    const db = await createDatabase({ driver: "surrealdb", url: "mem://", schema, forceNew: true });
    try {
      for (const [i, active] of [false, false, true, true, true].entries()) {
        await db.users.insert({
          name: `User ${i}`,
          bio: `laptop ${["one", "two", "three", "four", "five"][i]}`,
          age: 20 + i,
          active,
        });
      }
      // If where were applied after limit, the first 2 hits (both
      // inactive) would be filtered out and this would return 0.
      const hits = await db.users.search("laptop", { where: { active: true }, limit: 2 });
      expect(hits.length).toBe(2);
      expect(hits.every((h) => h.row.active)).toBe(true);
    } finally {
      await db.close();
    }
  }, 60000);
});

describe("SurrealDB ORM round-trip: transaction with a sync callback", () => {
  it("a plain-value callback commits and leaves later reads working", async () => {
    const fresh = await createDatabase({ driver: "surrealdb", url: "mem://", schema, forceNew: true });
    try {
      await fresh.users.insert({ name: "Ada", bio: "a", age: 36, active: true });
      // Same leak as the SQL async drivers: `(result as Promise).then`
      // threw a raw TypeError and left sessionOverride stuck on the dead
      // transaction session, so the next findMany failed with
      // `[Validation] Transaction not found`.
      const value = await fresh.transaction(() => 42 as unknown as Promise<number>);
      expect(value).toBe(42);
      expect((await fresh.users.findMany({})).map((u) => u.name)).toEqual(["Ada"]);
    } finally {
      await fresh.close();
    }
  }, 60000);
});

describe("SurrealDB ORM round-trip: in/notIn with null list members", () => {
  const nickSchema = {
    items: {
      id: col.id(),
      name: col.text(),
      nick: col.text().nullable(),
    },
  };
  it("in: [v, null] includes the null rows; notIn: [v, null] matches the rest on every driver", async () => {
    const fresh = await createDatabase({ driver: "surrealdb", url: "mem://", schema: nickSchema, forceNew: true });
    try {
      await fresh.items.insert({ name: "a", nick: null });
      await fresh.items.insert({ name: "b", nick: "x" });
      await fresh.items.insert({ name: "c", nick: "y" });
      const inRows = await fresh.items.findMany({ where: { nick: { in: ["x", null] } } as never });
      expect(inRows.map((r) => r.name).sort()).toEqual(["a", "b"]);
      const notInRows = await fresh.items.findMany({ where: { nick: { notIn: ["x", null] } } as never });
      expect(notInRows.map((r) => r.name).sort()).toEqual(["c"]);
    } finally {
      await fresh.close();
    }
  }, 60000);
});

describe("SurrealDB ORM round-trip: cursorPaginate over a nullable cursor column", () => {
  const nickSchema = {
    items: {
      id: col.id(),
      name: col.text(),
      nick: col.text().nullable(),
    },
  };
  it("walks every row exactly once in both directions", async () => {
    const fresh = await createDatabase({ driver: "surrealdb", url: "mem://", schema: nickSchema, forceNew: true });
    try {
      await fresh.items.insert({ name: "a", nick: "b" });
      await fresh.items.insert({ name: "b", nick: "a" });
      await fresh.items.insert({ name: "c", nick: null });
      for (const orderByDirection of ["asc", "desc"] as const) {
        const seen: string[] = [];
        let cursor: string | undefined;
        do {
          const page = await fresh.items.cursorPaginate({ limit: 1, cursorColumn: "nick", orderByDirection, cursor });
          seen.push(...page.data.map((r) => r.name));
          cursor = page.hasMore ? (page.nextCursor ?? undefined) : undefined;
        } while (cursor);
        expect(seen).toHaveLength(3);
        expect(new Set(seen).size).toBe(3);
      }
    } finally {
      await fresh.close();
    }
  }, 60000);
});
