// Regression tests for the migration-review round (fixes 1–8).
//
// Discipline: each test below failed on the pre-fix code against the real
// backend (no mocks) and passes after the fix. See docs/adapters.md for
// the per-driver limits these pin.
import { describe, it, expect, afterEach } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createDatabase, col, ColumnBuilder } from "../types/db";
import { createAdapter } from "../types/db/adapter";
import { DuckDBAdapter } from "../types/db/adapters/duckdb";
import { PGliteAdapter } from "../types/db/adapters/pglite";
import { SurrealDBAdapter } from "../types/db/adapters/surrealdb";
import { TursoAdapter } from "../types/db/adapters/turso";

const tmpDirs: string[] = [];
function tmpDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yatta-review-fixes-"));
  tmpDirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of tmpDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {}
  }
});

// ── Fix 1: DuckDB ORM delete must cascade / SET NULL ─────────────────────

describe("fix 1 — DuckDB ORM delete cascades and SET NULLs", () => {
  const schema = {
    users: { id: col.id(), name: col.text() },
    posts: {
      id: col.id(),
      title: col.text(),
      authorId: col.integer().references("users.id", { onDelete: "CASCADE" }),
    },
    comments: {
      id: col.id(),
      body: col.text(),
      postId: col.integer().references("posts.id", { onDelete: "SET NULL" }),
    },
  };

  it("Table.delete on a parent deletes CASCADE children (ORM path, not just session.delete)", async () => {
    const db = await createDatabase({ driver: "duckdb", path: ":memory:", schema, forceNew: true });
    try {
      const user = await db.users.insert({ name: "Ada" });
      const post = await db.posts.insert({ title: "hello", authorId: user.id });
      await db.comments.insert({ body: "nice", postId: post.id });
      expect(await db.posts.count()).toBe(1);
      expect(await db.comments.count()).toBe(1);

      const res = await db.users.delete({ where: { id: user.id } });
      expect(res.changes).toBe(1);
      expect(await db.posts.count()).toBe(0);
      // The comment survives: its post was cascade-deleted, so the
      // SET NULL action nulls its postId instead of deleting it.
      expect(await db.comments.count()).toBe(1);
      expect((await db.comments.findMany({}))[0]!.postId).toBeNull();
    } finally {
      await db.close();
    }
  }, 60_000);

  it("deleteById cascades too", async () => {
    const db = await createDatabase({ driver: "duckdb", path: ":memory:", schema, forceNew: true });
    try {
      const user = await db.users.insert({ name: "Ada" });
      await db.posts.insert({ title: "hello", authorId: user.id });
      expect(await db.users.deleteById(user.id)).toBe(true);
      expect(await db.posts.count()).toBe(0);
    } finally {
      await db.close();
    }
  }, 60_000);

  it("capabilities declare the emulated referential actions honestly", async () => {
    const duck = new DuckDBAdapter({ path: ":memory:" });
    expect(duck.capabilities.referentialActions).toBe("emulated");
    await duck.close();
    const sqlite = createAdapter("sqlite", { path: ":memory:" });
    expect(sqlite.capabilities.referentialActions).toBe("native");
    sqlite.close();
    const pg = new PGliteAdapter({});
    expect(pg.capabilities.referentialActions).toBe("native");
    await pg.close();
  }, 60_000);

  it("engine limit: a cascade inside a user transaction still fails loudly, a childless delete inside one works", async () => {
    // DuckDB 2.0.1's FK check does not see rows deleted earlier in
    // the same transaction, so an emulated cascade attempted inside
    // db.transaction() cannot work — it fails with the FK error, as
    // the direct session path does. A parent with no referencing rows
    // deletes fine inside a transaction.
    const db = await createDatabase({ driver: "duckdb", path: ":memory:", schema, forceNew: true });
    try {
      const user = await db.users.insert({ name: "Ada" });
      await db.posts.insert({ title: "hello", authorId: user.id });
      await expect(
        db.transaction(async (tx) => {
          await tx.users.delete({ where: { id: user.id } });
        }),
      ).rejects.toThrow(/foreign key/i);
      // The failed transaction rolled back: both rows are still there.
      expect(await db.posts.count()).toBe(1);
      const lone = await db.users.insert({ name: "Lone" });
      await db.transaction(async (tx) => {
        await tx.users.delete({ where: { id: lone.id } });
      });
      expect(await db.users.findFirst({ where: { id: lone.id } })).toBeNull();
    } finally {
      await db.close();
    }
  }, 60_000);
});

// ── Fix 2: DuckDB FK registry rebuilt on a reopened file DB ──────────────

describe("fix 2 — DuckDB FK registry survives a reopen without syncSchema", () => {
  const schema = {
    users: { id: col.id(), name: col.text() },
    posts: {
      id: col.id(),
      title: col.text(),
      authorId: col.integer().references("users.id", { onDelete: "CASCADE" }),
    },
    comments: {
      id: col.id(),
      body: col.text(),
      postId: col.integer().references("posts.id", { onDelete: "SET NULL" }),
    },
  } as any;

  it("session.delete cascades on a file DB reopened with ready() only", async () => {
    const dir = tmpDir();
    const file = path.join(dir, "app.duckdb");
    const first = new DuckDBAdapter({ path: file });
    await first.syncSchema(schema);
    const user = await first.insert("users", schema.users, { name: "Ada" });
    const post = await first.insert("posts", schema.posts, { title: "hi", authorId: user.id });
    await first.insert("comments", schema.comments, { body: "c", postId: post.id });
    await first.close();

    // Reopen with ready() only — no syncSchema, so the in-memory FK
    // registry is empty unless delete() rebuilds it from the catalog.
    const reopened = new DuckDBAdapter({ path: file });
    await reopened.ready();
    const user2 = await reopened.insert("users", schema.users, { name: "Bob" });
    await reopened.insert("posts", schema.posts, { title: "yo", authorId: user2.id });
    await reopened.delete("users", schema.users, { id: user2.id } as any);
    expect(await reopened.count("posts", schema.posts)).toBe(1);
    // The pre-existing rows still cascade too.
    await reopened.delete("users", schema.users, { id: user.id } as any);
    expect(await reopened.count("posts", schema.posts)).toBe(0);
    const comments = await reopened.find("comments", schema.comments, {});
    expect(comments.length).toBe(1);
    expect(comments[0]!["postId"]).toBeNull();
    await reopened.close();
  }, 60_000);

  it("ORM delete cascades on a file DB reopened with autoMigrate off", async () => {
    const ormSchema = {
      users: { id: col.id(), name: col.text() },
      posts: {
        id: col.id(),
        title: col.text(),
        authorId: col.integer().references("users.id", { onDelete: "CASCADE" }),
      },
      comments: {
        id: col.id(),
        body: col.text(),
        postId: col.integer().references("posts.id", { onDelete: "SET NULL" }),
      },
    };
    const dir = tmpDir();
    const file = path.join(dir, "app.duckdb");
    const first = await createDatabase({ driver: "duckdb", path: file, schema: ormSchema, forceNew: true });
    const user = await first.users.insert({ name: "Ada" });
    await first.posts.insert({ title: "hi", authorId: user.id });
    await first.close();

    const reopened = await createDatabase({ driver: "duckdb", path: file, schema: ormSchema, autoMigrate: false });
    try {
      await reopened.users.delete({ where: { id: user.id } });
      expect(await reopened.posts.count()).toBe(0);
    } finally {
      await reopened.close();
    }
  }, 60_000);

  it("reopen without syncSchema yields the EXACT registry: nullable CASCADE deletes, RESTRICT rejects", async () => {
    // The old catalog + nullability heuristic got all three of these
    // wrong on reopen: a nullable CASCADE column was treated as SET
    // NULL (children survived nulled), a non-nullable RESTRICT FK as
    // CASCADE (parent delete wrongly succeeded), and a nullable plain
    // FK as SET NULL (delete wrongly succeeded, reference nulled).
    // The persisted _yatta_fk_registry table records the declared
    // action verbatim, so the reopen reads the exact registry.
    const schema = {
      users: { id: col.id(), name: col.text() },
      posts: {
        id: col.id(),
        title: col.text(),
        authorId: col.integer().nullable().references("users.id", { onDelete: "CASCADE" }),
      },
      notes: {
        id: col.id(),
        body: col.text(),
        postId: col.integer().references("posts.id", { onDelete: "RESTRICT" }),
      },
      tags: {
        id: col.id(),
        label: col.text(),
        postId: col.integer().nullable().references("posts.id"),
      },
    } as any;
    const dir = tmpDir();
    const file = path.join(dir, "app.duckdb");
    const first = new DuckDBAdapter({ path: file });
    await first.syncSchema(schema);
    const userA = await first.insert("users", schema.users, { name: "A" });
    await first.insert("posts", schema.posts, { title: "a-post", authorId: userA.id });
    const userB = await first.insert("users", schema.users, { name: "B" });
    const postB = await first.insert("posts", schema.posts, { title: "b-post", authorId: userB.id });
    await first.insert("notes", schema.notes, { body: "n", postId: postB.id });
    await first.insert("tags", schema.tags, { label: "t", postId: postB.id });
    await first.close();

    const reopened = new DuckDBAdapter({ path: file });
    await reopened.ready();
    try {
      // Nullable CASCADE must delete the child, not SET NULL it.
      await reopened.delete("users", schema.users, { id: userA.id } as any);
      expect(await reopened.count("posts", schema.posts)).toBe(1);

      // Non-nullable RESTRICT must reject the parent delete — and the
      // nullable plain FK must reject it too, not null the reference.
      await expect(
        reopened.delete("posts", schema.posts, { id: postB.id } as any),
      ).rejects.toThrow();
      expect(await reopened.count("posts", schema.posts)).toBe(1);
      expect(await reopened.count("notes", schema.notes)).toBe(1);
      const tags = await reopened.find("tags", schema.tags, {});
      expect(tags.length).toBe(1);
      expect(tags[0]!["postId"]).toBe(postB.id);
    } finally {
      await reopened.close();
    }
  }, 60_000);

  it("listTables() hides the FK registry table like the migration log", async () => {
    const schema = {
      users: { id: col.id(), name: col.text() },
      posts: {
        id: col.id(),
        title: col.text(),
        authorId: col.integer().references("users.id", { onDelete: "CASCADE" }),
      },
    } as any;
    const dir = tmpDir();
    const file = path.join(dir, "app.duckdb");
    const first = new DuckDBAdapter({ path: file });
    await first.syncSchema(schema);
    expect(await first.listTables()).toEqual(["posts", "users"]);
    await first.close();
    const reopened = new DuckDBAdapter({ path: file });
    await reopened.ready();
    expect(await reopened.listTables()).toEqual(["posts", "users"]);
    await reopened.close();
  }, 60_000);
});

// ── Fix 3: PGlite __yatta_tsv goes stale when searchable columns change ──

describe("fix 3 — PGlite search vector tracks searchable-column changes", () => {
  const v1 = {
    items: {
      id: col.id(),
      title: col.text().searchable(),
      body: col.text().searchable(),
    },
  } as any;
  const v2 = {
    items: {
      id: col.id(),
      title: col.text().searchable(),
      body: col.text().searchable(),
      notes: col.text().nullable().searchable(),
    },
  } as any;
  const v3 = {
    items: {
      id: col.id(),
      title: col.text().searchable(),
      body: col.text(),
      notes: col.text().nullable().searchable(),
    },
  } as any;

  const searchOne = (s: PGliteAdapter, schema: any, term: string) =>
    s.search("items", schema.items, {
      tokens: [term],
      expandedGroups: [[[term]]],
      columns: [],
      typoCorrection: false,
    });

  it("adding a searchable column makes its terms findable; removing one drops ghost hits", async () => {
    const dir = tmpDir();
    const s = new PGliteAdapter({ dataDir: path.join(dir, "pgdata") });
    try {
      await s.syncSchema(v1);
      await s.insert("items", v1.items, { title: "alpha", body: "ghostspeak" });
      expect((await searchOne(s, v1, "alpha")).length).toBe(1);

      // Add a searchable column and a row whose new term lives only there.
      await s.syncSchema(v2);
      await s.insert("items", v2.items, { title: "second", body: "plain", notes: "zebraquux" });
      expect((await searchOne(s, v2, "zebraquux")).length).toBe(1);

      // Remove `body` from the searchable set: its old term must stop matching.
      await s.syncSchema(v3);
      expect((await searchOne(s, v3, "ghostspeak")).length).toBe(0);
      // …while terms in still-searchable columns keep matching.
      expect((await searchOne(s, v3, "zebraquux")).length).toBe(1);
    } finally {
      await s.close();
    }
  }, 120_000);
});

// ── Fix 4: SurrealDB explicit null on insert vs column defaults ──────────

describe("fix 4 — SurrealDB explicit nulls survive insert on defaulted columns", () => {
  const schema = {
    items: {
      id: col.id(),
      meta: col.json().nullable(),
      note: col.text().nullable().default("dflt"),
      flag: col.boolean().nullable(),
      nick: col.text().nullable().default("dflt"),
    },
  } as any;

  it("inserting nulls for defaulted json/text/boolean columns reads back null; omitting them yields the default", async () => {
    const s = new SurrealDBAdapter({ url: "mem://" });
    try {
      await s.syncSchema(schema);
      const nulled = await s.insert("items", schema.items, { meta: null, note: null, flag: null, nick: null });
      expect(nulled.meta).toBeNull();
      expect(nulled.note).toBeNull();
      expect(nulled.flag).toBeNull();
      expect(nulled.nick).toBeNull();

      const omitted = await s.insert("items", schema.items, {});
      expect(omitted.meta).toEqual({});
      expect(omitted.note).toBe("dflt");
      expect(omitted.flag).toBe(false);
      expect(omitted.nick).toBe("dflt");
    } finally {
      await s.close();
    }
  }, 60_000);
});

// ── Fix 5: SurrealDB text ops throw when a column holds null ─────────────

describe("fix 5 — SurrealDB text filters skip null rows instead of throwing", () => {
  const schema = {
    users: {
      id: col.id(),
      nick: col.text().nullable(),
      name: col.text(),
    },
  } as any;

  it("contains / startsWith / endsWith / like all work with a null in the column", async () => {
    const s = new SurrealDBAdapter({ url: "mem://" });
    try {
      await s.syncSchema(schema);
      await s.insert("users", schema.users, { name: "Bob", nick: null });
      await s.insert("users", schema.users, { name: "Bobby", nick: "bobby" });
      await s.insert("users", schema.users, { name: "Alice", nick: "alice" });

      const contains = await s.find("users", schema.users, { where: { nick: { contains: "ob" } } as any });
      expect(contains.map((r) => r.name)).toEqual(["Bobby"]);
      const starts = await s.find("users", schema.users, { where: { nick: { startsWith: "bob" } } as any });
      expect(starts.map((r) => r.name)).toEqual(["Bobby"]);
      const ends = await s.find("users", schema.users, { where: { nick: { endsWith: "bby" } } as any });
      expect(ends.map((r) => r.name)).toEqual(["Bobby"]);
      const like = await s.find("users", schema.users, { where: { nick: { like: "%obb%" } } as any });
      expect(like.map((r) => r.name)).toEqual(["Bobby"]);
      // A term matching nothing still returns [] rather than throwing.
      const none = await s.find("users", schema.users, { where: { nick: { contains: "zzz" } } as any });
      expect(none).toEqual([]);
    } finally {
      await s.close();
    }
  }, 60_000);
});

// ── Fix 6: session.upsert with an empty updateRow ─────────────────────────

describe("fix 6 — session.upsert with an empty updateRow returns the existing row", () => {
  const schema = {
    users: { id: col.id(), name: col.text(), age: col.integer() },
  } as any;

  it("SQLite", () => {
    const s = createAdapter("sqlite", { path: ":memory:" });
    try {
      s.syncSchema(schema);
      const row = s.insert("users", schema.users, { name: "Ada", age: 36 });
      const out = s.upsert("users", schema.users, {
        where: { name: "Ada" } as any,
        conflictColumns: ["name"],
        createRow: { name: "Ada", age: 1 },
        updateRow: {},
      });
      expect(out.id).toBe(row.id);
      expect(out.age).toBe(36);
      expect(s.count("users", schema.users)).toBe(1);
    } finally {
      s.close();
    }
  });

  it("Turso", async () => {
    const s = new TursoAdapter({ path: ":memory:" });
    try {
      await s.syncSchema(schema);
      const row = await s.insert("users", schema.users, { name: "Ada", age: 36 });
      const out = await s.upsert("users", schema.users, {
        where: { name: "Ada" } as any,
        conflictColumns: ["name"],
        createRow: { name: "Ada", age: 1 },
        updateRow: {},
      });
      expect(out.id).toBe(row.id);
      expect(out.age).toBe(36);
      expect(await s.count("users", schema.users)).toBe(1);
    } finally {
      await s.close();
    }
  }, 60_000);

  it("DuckDB", async () => {
    const s = new DuckDBAdapter({ path: ":memory:" });
    try {
      await s.syncSchema(schema);
      const row = await s.insert("users", schema.users, { name: "Ada", age: 36 });
      const out = await s.upsert("users", schema.users, {
        where: { name: "Ada" } as any,
        conflictColumns: ["name"],
        createRow: { name: "Ada", age: 1 },
        updateRow: {},
      });
      expect(out.id).toBe(row.id);
      expect(out.age).toBe(36);
      expect(await s.count("users", schema.users)).toBe(1);
    } finally {
      await s.close();
    }
  }, 60_000);
});

// ── Fix 7: restore() leaves a stale searchVocabulary ─────────────────────

describe("fix 7 — restore() clears the cached search vocabulary", () => {
  const schema = {
    users: {
      id: col.id(),
      name: col.text().searchable(),
      bio: col.text().searchable(),
      age: col.integer(),
      active: col.boolean(),
      tags: col.json<string[]>(),
    },
  } as any;

  it("SQLite: vocabulary after restore reflects the restored file, not the pre-restore rows", () => {
    const dir = tmpDir();
    const dbPath = path.join(dir, "app.db");
    const s = createAdapter("sqlite", { path: dbPath });
    try {
      s.syncSchema(schema);
      const ada = s.insert("users", schema.users, { name: "Ada", bio: "apple pie", age: 36, active: true, tags: [] });
      s.syncSearchRow("users", schema.users, ada, "insert");
      expect(s.searchVocabulary("users", schema.users).has("apple")).toBe(true);
      const backupPath = path.join(dir, "b.db");
      s.backup(backupPath);

      const bob = s.insert("users", schema.users, { name: "Bob", bio: "zebra stripes", age: 41, active: false, tags: [] });
      s.syncSearchRow("users", schema.users, bob, "insert");
      expect(s.searchVocabulary("users", schema.users).has("zebra")).toBe(true);

      s.restore(backupPath);
      const vocab = s.searchVocabulary("users", schema.users);
      expect(vocab.has("apple")).toBe(true);
      expect(vocab.has("zebra")).toBe(false);
    } finally {
      s.close();
    }
  });

  it("Turso: vocabulary after restore reflects the restored file, not the pre-restore rows", async () => {
    const dir = tmpDir();
    const dbPath = path.join(dir, "app.db");
    const s = new TursoAdapter({ path: dbPath });
    try {
      await s.syncSchema(schema);
      const ada = await s.insert("users", schema.users, { name: "Ada", bio: "apple pie", age: 36, active: true, tags: [] });
      await s.syncSearchRow("users", schema.users, ada, "insert");
      expect((await s.searchVocabulary("users", schema.users)).has("apple")).toBe(true);
      const backupPath = path.join(dir, "b.db");
      await s.backup(backupPath);

      const bob = await s.insert("users", schema.users, { name: "Bob", bio: "zebra stripes", age: 41, active: false, tags: [] });
      await s.syncSearchRow("users", schema.users, bob, "insert");
      expect((await s.searchVocabulary("users", schema.users)).has("zebra")).toBe(true);

      await s.restore(backupPath);
      const vocab = await s.searchVocabulary("users", schema.users);
      expect(vocab.has("apple")).toBe(true);
      expect(vocab.has("zebra")).toBe(false);
    } finally {
      await s.close();
    }
  }, 60_000);
});

// ── Fix 8: SurrealDB BLOB reads back as ArrayBuffer, not Uint8Array ──────

describe("fix 8 — SurrealDB BLOB round-trips as Uint8Array", () => {
  it("session-level BLOB round-trip returns a Uint8Array", async () => {
    const schema = {
      blobs: {
        id: col.id(),
        data: new ColumnBuilder("BLOB", { notNull: true }),
      },
    } as any;
    const s = new SurrealDBAdapter({ url: "mem://" });
    try {
      await s.syncSchema(schema);
      const bytes = new Uint8Array([0, 255, 16, 42]);
      const row = await s.insert("blobs", schema.blobs, { data: bytes });
      expect(row.data).toBeInstanceOf(Uint8Array);
      expect([...(row.data as Uint8Array)]).toEqual([0, 255, 16, 42]);
      const found = await s.find("blobs", schema.blobs, {});
      expect(found[0]!.data).toBeInstanceOf(Uint8Array);
      expect([...(found[0]!.data as Uint8Array)]).toEqual([0, 255, 16, 42]);
    } finally {
      await s.close();
    }
  }, 60_000);
});
