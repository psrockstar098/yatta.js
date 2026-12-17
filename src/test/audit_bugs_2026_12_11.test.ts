// Regression tests for the 2026-12-11 audit fixes in job.ts, realtime.ts,
// cache_queue.ts, db/sql_compiler.ts and db/table.ts.
import { describe, expect, test } from "bun:test";
import {
  createJobs,
  createCron,
  MemoryJobStore,
  CronExpression,
} from "../types/job";
import {
  createRealtime,
  sse,
  MetricsCollector,
  SSEChannel,
} from "../types/realtime";
import {
  createCache,
  SQLiteL2CacheStore,
  duration as cacheDuration,
} from "../types/cache_queue";
import { createDatabase, col } from "../types/db";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const quiet = { debug() {}, info() {}, warn() {}, error() {} };

describe("jobs: cron/interval timers", () => {
  test("interval longer than 24.8 days does not fire immediately (setTimeout overflow)", async () => {
    const cron = createCron();
    let n = 0;
    cron.every("40d", async () => { n++; }, "long");
    await sleep(120);
    cron.stop();
    expect(n).toBe(0);
  });

  test("cron date >24.8 days out does not fire immediately", async () => {
    const cron = createCron();
    let n = 0;
    const d = new Date(Date.now() + 40 * 86_400_000);
    const expr = `${d.getMinutes()} ${d.getHours()} ${d.getDate()} ${d.getMonth() + 1} *`;
    cron.schedule("far", expr, async () => { n++; });
    await sleep(120);
    cron.stop();
    expect(n).toBe(0);
  });

  test("zero interval is rejected instead of busy-looping", () => {
    const cron = createCron();
    expect(() => cron.every(0, async () => {}, "z")).toThrow(/greater than 0/);
    expect(() => cron.every("0s" as never, async () => {}, "z2")).toThrow(/greater than 0/);
  });

  test("invalid replacement schedule leaves the old task running", async () => {
    const cron = createCron();
    let n = 0;
    cron.every(20, async () => { n++; }, "task");
    await sleep(50);
    expect(() => cron.schedule("task", "bogus", async () => { n += 100; })).toThrow();
    const before = n;
    await sleep(70);
    cron.stop();
    expect(n).toBeGreaterThan(before);
    expect(n).toBeLessThan(100);
  });

  test("cron parser rejects non-integer fields instead of truncating them", () => {
    for (const expr of ["5abc * * * *", "5.9 * * * *", "*/2abc * * * *", "1-5x * * * *", "0 0 * * MON", "99/2 * * * *"]) {
      expect(() => new CronExpression(expr)).toThrow();
    }
    expect(() => new CronExpression("*/15 9-17 * * 1-5")).not.toThrow();
  });
});

describe("jobs: validation and handler failures", () => {
  test("enqueue rejects invalid runAt / attempts / priority", async () => {
    const jobs = createJobs({ store: new MemoryJobStore() });
    await expect(jobs.enqueue("x", {}, { runAt: new Date("bogus") })).rejects.toThrow(/runAt/);
    await expect(jobs.enqueue("x", {}, { runAt: Number.NaN })).rejects.toThrow(/runAt/);
    await expect(jobs.enqueue("x", {}, { attempts: Number.NaN })).rejects.toThrow(/attempts/);
    await expect(jobs.enqueue("x", {}, { attempts: 0 })).rejects.toThrow(/attempts/);
    await expect(jobs.enqueue("x", {}, { attempts: 1.5 })).rejects.toThrow(/attempts/);
    await expect(jobs.enqueue("x", {}, { priority: Number.NaN })).rejects.toThrow(/priority/);
    await expect(jobs.enqueue("x", {}, { priority: Infinity })).rejects.toThrow(/priority/);
    const ok = await jobs.enqueue("x", {}, { attempts: 1, priority: "high" });
    expect(ok.maxAttempts).toBe(1);
    expect(ok.priority).toBe(50);
  });

  test("worker rejects NaN / zero / fractional concurrency", () => {
    const jobs = createJobs({ store: new MemoryJobStore() });
    expect(() => jobs.worker("a", { concurrency: Number.NaN })).toThrow(/concurrency/);
    expect(() => jobs.worker("b", { concurrency: 0 })).toThrow(/concurrency/);
    expect(() => jobs.worker("c", { concurrency: 2.5 })).toThrow(/concurrency/);
  });

  test("handler throwing undefined is a failure, not a completion", async () => {
    const jobs = createJobs({ store: new MemoryJobStore() });
    let completed = false;
    let failed = false;
    jobs.handle("boom", async () => { throw undefined; });
    const j = await jobs.enqueue("boom", {}, { attempts: 1 });
    jobs.worker("default", {
      pollInterval: 10,
      onCompleted: () => { completed = true; },
      onFailed: () => { failed = true; },
    });
    await sleep(200);
    await jobs.stopAll();
    expect(completed).toBe(false);
    expect(failed).toBe(true);
    expect((await jobs.store.getJob(j.id))?.state).toBe("dead");
  });
});

describe("realtime: websocket fail-closed", () => {
  async function withWs(rt: ReturnType<typeof createRealtime<Record<string, unknown>>>, send: (ws: WebSocket) => void) {
    const server = Bun.serve({
      port: 0,
      fetch: ((req: Request, srv: never) => rt.connect(req, srv)) as never,
      websocket: rt.websocket,
    });
    try {
      const ws = new WebSocket(`ws://localhost:${server.port}/`);
      await new Promise((r) => { ws.onopen = r; });
      send(ws);
      await sleep(200);
      ws.close();
    } finally {
      server.stop(true);
    }
  }

  test("throwing authorize.send denies instead of delivering as raw", async () => {
    const seen: string[] = [];
    const rt = createRealtime({
      logger: quiet,
      authorize: { send: async () => { throw new Error("auth db down"); } },
      handlers: { message: (_c, event) => { seen.push(event); } },
    });
    await withWs(rt, (ws) => {
      ws.send(JSON.stringify({ event: "admin.delete", data: { id: 1 } }));
      ws.send("null");
      ws.send("not json");
    });
    expect(seen).toEqual([]);
  });

  test("throwing validator denies", async () => {
    const seen: string[] = [];
    const rt = createRealtime({
      logger: quiet,
      validate: () => { throw new Error("validator down"); },
      handlers: { message: (_c, event) => { seen.push(event); } },
    });
    await withWs(rt, (ws) => ws.send(JSON.stringify({ event: "x", data: {} })));
    expect(seen).toEqual([]);
  });

  test("throwing handler is invoked exactly once", async () => {
    const seen: string[] = [];
    const rt = createRealtime({
      logger: quiet,
      handlers: {
        message: (_c, event) => {
          seen.push(event);
          if (event === "boom") throw new Error("handler fail");
        },
      },
    });
    await withWs(rt, (ws) => ws.send(JSON.stringify({ event: "boom", data: {} })));
    expect(seen).toEqual(["boom"]);
  });

  test("non-JSON still reaches handler as raw when no authorize guard is set", async () => {
    const seen: string[] = [];
    const rt = createRealtime({
      logger: quiet,
      handlers: { message: (_c, event) => { seen.push(event); } },
    });
    await withWs(rt, (ws) => ws.send("hello there"));
    expect(seen).toEqual(["raw"]);
  });
});

describe("realtime: SSE metrics, broadcast, channels", () => {
  test("SSE gauge decrements when handler closes the client", async () => {
    const metrics = new MetricsCollector();
    const res = sse(
      new Request("http://x/sse"),
      (c) => { c.send("done", { ok: 1 }); c.close(); },
      { heartbeatInterval: 0 },
      undefined,
      metrics,
    );
    await res.text();
    await sleep(20);
    expect(metrics.snapshot(0).sseConnections).toBe(0);
  });

  test("broadcast of unserializable data throws before history/subscribers", () => {
    const ch = new SSEChannel("t", undefined, 10);
    const got: string[] = [];
    const fake = (name: string) => ({
      signal: new AbortController().signal,
      send: () => { got.push(name); },
    });
    ch.subscribe(fake("a") as never);
    const circ: Record<string, unknown> = {};
    circ.self = circ;
    expect(() => ch.broadcast("evt", circ, "id1")).toThrow();
    expect(got).toEqual([]);
    // History was not poisoned: replay is a no-op, not a throw.
    expect(() => ch.replayHistory(fake("c") as never, "id0")).not.toThrow();
    expect(() => ch.broadcast("evt", undefined, "id2")).toThrow(/undefined/);
  });

  test("one throwing subscriber does not starve the others", () => {
    const ch = new SSEChannel("t2", undefined, 10);
    const got: string[] = [];
    const bad = {
      signal: new AbortController().signal,
      send: () => { throw new Error("client gone"); },
    };
    const good = {
      signal: new AbortController().signal,
      send: () => { got.push("good"); },
    };
    ch.subscribe(bad as never);
    ch.subscribe(good as never);
    ch.broadcast("evt", { ok: 1 });
    expect(got).toEqual(["good"]);
  });

  test("stale channel onEmpty does not delete the replacement channel", () => {
    const rt = createRealtime({ logger: quiet });
    const fake = () => ({ signal: new AbortController().signal, send() {} });
    const c1 = rt.channel("room");
    const f1 = fake();
    c1.subscribe(f1 as never);
    c1.remove(f1 as never);
    const c2 = rt.channel("room");
    const f2 = fake();
    c2.subscribe(f2 as never);
    c1.remove(f1 as never);
    expect(rt.getChannel("room")).toBe(c2);
    expect(c2.size).toBe(1);
  });
});

describe("cache: resurrection guard", () => {
  test("delete during remember does not resurrect", async () => {
    const c = createCache();
    await c.set("k", "old");
    const p = c.remember("k", "1m", async () => { await sleep(40); return "new"; }, { force: true });
    await sleep(10);
    await c.delete("k");
    expect(await p).toBe("new");
    expect(await c.get("k")).toBeNull();
  });

  test("clear during remember does not resurrect", async () => {
    const c = createCache();
    const p = c.remember("k", "1m", async () => { await sleep(40); return "new"; });
    await sleep(10);
    await c.clear();
    await p;
    expect(await c.get("k")).toBeNull();
  });

  test("invalidateTags during SWR refresh does not resurrect", async () => {
    const c = createCache();
    await c.set("k", "stale", { ttl: 20, swr: "10s", tags: ["users"] });
    await sleep(40);
    const r = await c.remember(
      "k", "1m",
      async () => { await sleep(40); return "fresh"; },
      { swr: "10s", tags: ["users"] },
    );
    expect(r).toBe("stale");
    await c.invalidateTags(["users"]);
    await sleep(80);
    expect(await c.get("k")).toBeNull();
  });

  test("explicit set during remember wins over the factory result", async () => {
    const c = createCache();
    const p = c.remember("k", "1m", async () => { await sleep(40); return "factory"; });
    await sleep(10);
    await c.set("k", "explicit");
    await p;
    expect(await c.get<string>("k")).toBe("explicit");
  });

  test("SWR refresh keeps the swr window for the next cycle", async () => {
    const c = createCache();
    let n = 0;
    const f = async () => { n++; return "v" + n; };
    await c.remember("k", 30, f, { swr: "10s" });
    await sleep(50);
    expect(await c.remember("k", 30, f, { swr: "10s" })).toBe("v1");
    await sleep(30); // background refresh -> v2 (must retain swr)
    await sleep(50); // v2 expires, inside its swr window
    const raced = await Promise.race([
      c.remember("k", 30, async () => { await sleep(80); return "v3"; }, { swr: "10s" })
        .then((v) => "resolved:" + v),
      sleep(20).then(() => "pending"),
    ]);
    expect(raced).toBe("resolved:v2");
  });
});

describe("cache: L2 backfill and validation", () => {
  test("backfill preserves tags so invalidateTags evicts the copy", async () => {
    const l2 = new SQLiteL2CacheStore(":memory:", undefined, 0);
    try {
      const c1 = createCache({ l2Storage: l2 });
      await c1.set("k", "v", { ttl: "1m", tags: ["users"], consistency: "sync" });
      const c2 = createCache({ l2Storage: l2 });
      expect(await c2.get<string>("k")).toBe("v");
      expect(await c2.invalidateTags(["users"])).toBe(1);
      expect(await c2.get("k")).toBeNull();
    } finally {
      await l2.close();
    }
  });

  test("expired record from a custom L2 is not backfilled as immortal", async () => {
    const l2 = {
      get: async () => ({ value: "ghost", expiresAt: Date.now() - 1000 }),
      set: async () => {},
      delete: async () => {},
      invalidateTags: async () => 0,
      cleanupExpired: async () => 0,
      clear: async () => {},
      close: async () => {},
    };
    const c = createCache({ l2Storage: l2 as never });
    expect(await c.get("k")).toBeNull();
    await sleep(30);
    expect(await c.get("k")).toBeNull();
    expect(c.getMetrics().size).toBe(0);
  });

  test("maxItems / tags / duration validation", async () => {
    expect(() => createCache({ maxItems: Number.NaN })).toThrow(/maxItems/);
    expect(() => createCache({ maxItems: 2.5 })).toThrow(/maxItems/);
    expect(() => createCache({ maxItems: Infinity })).toThrow(/maxItems/);
    expect(() => createCache({ maxItems: -1 })).toThrow(/maxItems/);
    const c = createCache();
    await expect(c.set("k", 1, { tags: "users" as never })).rejects.toThrow(/tags/);
    await expect(c.set("k", 1, { tags: [42] as never })).rejects.toThrow(/tags/);
    expect(() => cacheDuration(("9".repeat(400) + "w") as never)).toThrow(/non-finite/);
    let factoryCalls = 0;
    await expect(
      c.remember("k2", "bogus" as never, async () => { factoryCalls++; return 1; }),
    ).rejects.toThrow();
    expect(factoryCalls).toBe(0);
  });
});

describe("orm: compileWhere / select / upsert", () => {
  function makeDb() {
    const schema = {
      users: {
        id: col.id(),
        email: col.text(),
        name: col.text().nullable(),
        age: col.integer().nullable(),
        role: col.text().default("member"),
      },
    };
    const db = createDatabase({ path: ":memory:", schema, forceNew: true }) as never as {
      users: {
        insert: (r: Record<string, unknown>) => unknown;
        findMany: (o?: Record<string, unknown>) => Array<Record<string, unknown>>;
        upsert: (o: Record<string, unknown>) => unknown;
        delete: (o: Record<string, unknown>) => unknown;
        update: (o: Record<string, unknown>) => unknown;
      };
      close: () => void;
    };
    db.users.insert({ email: "a@x", name: "Alice", age: 30, role: "admin" });
    db.users.insert({ email: "b@x", name: null, age: null, role: "member" });
    return db;
  }

  test("empty/invalid operators throw instead of widening the query", () => {
    const db = makeDb();
    try {
      expect(() => db.users.findMany({ where: { role: {} } })).toThrow(/Empty filter operator/);
      expect(() => db.users.findMany({ where: { role: { eq: undefined } } })).toThrow(/undefined/);
      expect(() => db.users.findMany({ where: { name: { isNull: "yes" } } })).toThrow(/isNull/);
      expect(() => db.users.findMany({ where: { age: { gt: null } } })).toThrow(/gt/);
      // in/notIn null members match null rows (pinned wip semantics,
      // same on every driver) — they do not throw and do not widen:
      // notIn [30, null] excludes age 30 AND the null-age row.
      expect(db.users.findMany({ where: { age: { notIn: [30, null] } } })).toHaveLength(0);
      expect(db.users.findMany({ where: { age: { in: [null] } } })).toHaveLength(1);
      expect(() => db.users.findMany({ where: { role: undefined } })).toThrow(/undefined/);
      expect(() => db.users.findMany({ where: { age: Number.NaN } })).toThrow(/finite/);
      // The dangerous shape: delete narrowed by a dropped clause.
      expect(() =>
        db.users.delete({ where: { role: "member", name: { isNull: "true" } } }),
      ).toThrow(/isNull/);
      expect(db.users.findMany()).toHaveLength(2);
    } finally {
      db.close();
    }
  });

  test("select [] rejects, select ['*'] expands", () => {
    const db = makeDb();
    try {
      expect(() => db.users.findMany({ select: [] })).toThrow(/select/);
      const rows = db.users.findMany({ select: ["*", "id"] });
      expect(rows).toHaveLength(2);
      expect(rows[0]!.email).toBe("a@x");
      expect(rows[0]!.role).toBe("admin");
    } finally {
      db.close();
    }
  });

  test("upsert with empty where refuses instead of overwriting the first row", () => {
    const db = makeDb();
    try {
      expect(() =>
        db.users.upsert({ where: {}, create: { email: "new@x" }, update: { role: "PWNED" } }),
      ).toThrow(/upsert/);
      expect(() =>
        db.users.upsert({ where: { AND: [{}] }, create: { email: "new@x" }, update: { role: "PWNED" } }),
      ).toThrow(/upsert/);
      const rows = db.users.findMany();
      expect(rows.map((r) => r.role)).toEqual(["admin", "member"]);
      // A real upsert still works.
      db.users.upsert({ where: { email: "a@x" }, create: { email: "a@x" }, update: { role: "owner" } });
      expect(db.users.findMany({ where: { email: "a@x" } })[0]!.role).toBe("owner");
    } finally {
      db.close();
    }
  });

  test("update/delete with tautology where still require allowAll", () => {
    const db = makeDb();
    try {
      expect(() => db.users.update({ where: { AND: [] }, data: { role: "x" } })).toThrow(/allowAll/);
      expect(() => db.users.delete({ where: { AND: [{}] } })).toThrow(/allowAll/);
      expect(db.users.findMany()).toHaveLength(2);
    } finally {
      db.close();
    }
  });
});
