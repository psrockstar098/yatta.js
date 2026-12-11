// Bulk insertMany regression tests (2026-12-11 DB optimization):
// multi-row VALUES / bound-array chunks must preserve per-row semantics —
// returned rows in input order, FTS sync, heterogeneous fallback,
// explicit ids, and atomic rollback when a chunk fails.
import { describe, it, expect } from "bun:test";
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
};

describe("bulk insertMany (sqlite)", () => {
  it("returns rows in input order with ids, and search sees them", () => {
    const db: any = createDatabase({ path: ":memory:", schema, forceNew: true });
    const rows = db.users.insertMany(
      Array.from({ length: 300 }, (_, i) => ({
        name: `user ${i}`,
        bio: `laptop bio ${i}`,
        age: 20 + (i % 50),
        active: i % 2 === 0,
      })),
    );
    expect(rows.length).toBe(300);
    expect(rows[0].name).toBe("user 0");
    expect(rows[299].name).toBe("user 299");
    expect(rows[299].id).toBeGreaterThan(rows[0].id);
    expect(rows[0].active).toBe(true);
    expect(db.users.count()).toBe(300);
    const hits = db.users.search("laptop", { limit: 5 });
    expect(hits.length).toBeGreaterThan(0);
    db.close();
  });

  it("heterogeneous rows fall back and still insert", () => {
    const db: any = createDatabase({ path: ":memory:", schema, forceNew: true });
    const rows = db.users.insertMany([
      { name: "a", bio: "x", age: 1, active: true },
      { name: "b", bio: "y", age: 2 },
    ]);
    expect(rows.length).toBe(2);
    expect(db.users.count()).toBe(2);
    db.close();
  });

  it("explicit ids are honoured", () => {
    const db: any = createDatabase({ path: ":memory:", schema, forceNew: true });
    const rows = db.users.insertMany([
      { id: 100, name: "a", bio: "x", age: 1, active: true },
      { id: 101, name: "b", bio: "y", age: 2, active: false },
    ]);
    expect(rows.map((r: any) => r.id)).toEqual([100, 101]);
    db.close();
  });

  it("a failing chunk rolls the whole batch back", () => {
    const db: any = createDatabase({ path: ":memory:", schema, forceNew: true });
    expect(() =>
      db.users.insertMany([
        { id: 1, name: "a", bio: "x", age: 1, active: true },
        { id: 1, name: "dup", bio: "y", age: 2, active: false },
      ]),
    ).toThrow();
    expect(db.users.count()).toBe(0);
    db.close();
  });
});

describe("bulk insertMany (surrealdb)", () => {
  it("bound-array chunks assign sequence ids in order", async () => {
    const db: any = await createDatabase({ driver: "surrealdb", url: "mem://", schema, forceNew: true });
    const rows = await db.users.insertMany(
      Array.from({ length: 250 }, (_, i) => ({
        name: `user ${i}`,
        bio: `laptop bio ${i}`,
        age: 25,
        active: true,
      })),
    );
    expect(rows.length).toBe(250);
    expect(rows[0].id).toBe(1);
    expect(rows[249].id).toBe(250);
    expect(await db.users.count()).toBe(250);
    const next = await db.users.insert({ name: "next", bio: "laptop", age: 30, active: true });
    expect(next.id).toBe(251);
    await db.close();
  });
});
