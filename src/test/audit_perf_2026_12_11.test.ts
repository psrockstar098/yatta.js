// Audit perf fixes 2026-12-11: observer sampling honored + sqlite columnsOf memo.
//
// Sampling used to be a flag nobody read at record time: endSpan recorded
// the transaction and span unconditionally, so tracesSampleRate 0 and 0.1
// recorded (and cost) exactly as much as 1. These tests pin the recorded
// counts, not just the sampled flag.
import { describe, it, expect } from "bun:test";
import { Observer } from "../types/observe";
import { SqliteAdapter } from "../types/db/adapters/sqlite";
import { col } from "../types/db/schema";

function observerWith(rate: number) {
  return new Observer({
    service: "audit-perf",
    environment: "test",
    dashboard: false,
    tracesSampleRate: rate,
  } as any);
}

const req = (headers?: Record<string, string>) =>
  new Request("http://x/users/42", { headers });

describe("observer sampling is honored at record time", () => {
  it("rate 0 records no span, transaction or in-flight entry, but still serves + sets x-trace-id", async () => {
    const obs = observerWith(0);
    let inFlightDuring = -1;
    const handler = obs.instrument(async () => {
      inFlightDuring = obs.tracer.getInFlightRequests().length;
      return new Response("ok", { status: 200 });
    });

    const res = await handler(req());

    expect(res.status).toBe(200);
    // Header kept at every rate: clients/errors correlate on it.
    expect(res.headers.get("x-trace-id")).toBeTruthy();
    expect(inFlightDuring).toBe(0);
    expect(obs.spans.size).toBe(0);
    expect(obs.transactions.size).toBe(0);
    obs.stop();
  });

  it("rate 1 records the server span and transaction", async () => {
    const obs = observerWith(1);
    const handler = obs.instrument(
      async () => new Response("ok", { status: 200 }),
      () => "/users/:n",
    );

    const res = await handler(req());

    expect(res.headers.get("x-trace-id")).toBeTruthy();
    expect(obs.spans.size).toBe(1);
    expect(obs.spans.all()[0]!.kind).toBe("server");
    expect(obs.transactions.size).toBe(1);
    expect(obs.transactions.all()[0]!.route).toBe("/users/:n");
    obs.stop();
  });

  it("rate 0.1 records one request in ten, whole", async () => {
    const obs = observerWith(0.1);
    const handler = obs.instrument(async () => new Response("ok"));

    for (let i = 0; i < 100; i++) await handler(req());

    // Deterministic every-10th sampling: exactly 10 of 100.
    expect(obs.transactions.size).toBe(10);
    expect(obs.spans.size).toBe(10);
    obs.stop();
  });

  it("unsampled request: subsystem wrappers record nothing and return real values", async () => {
    const obs = observerWith(0);
    const cache: any = {
      get: async (k: string) => ({ k }),
      set: async () => {},
    };
    const db: any = {
      run: (_sql: string) => [{ id: 1 }],
      users: { findMany: async () => [{ id: 1 }] },
    };
    obs.attach("cache", cache);
    const wrappedDb = obs.attach("db", db);

    const handler = obs.instrument(async () => {
      const hit = await cache.get("user:1");
      const rows = await wrappedDb.users.findMany();
      const raw = wrappedDb.run("SELECT * FROM users WHERE id = 1");
      obs.errors.breadcrumb("http", "must not be recorded");
      return Response.json({ hit, rows, raw });
    });

    const res = await handler(req());
    expect(await res.json()).toEqual({
      hit: { k: "user:1" },
      rows: [{ id: 1 }],
      raw: [{ id: 1 }],
    });
    expect(obs.spans.size).toBe(0);
    expect(obs.transactions.size).toBe(0);
    expect(obs.slowQueries.size).toBe(0);

    // The breadcrumb must not have leaked into the global trail either.
    const issue = obs.errors.capture(new Error("after unsampled"));
    expect(
      issue.occurrences[0]!.breadcrumbs.map((b) => b.message),
    ).not.toContain("must not be recorded");
    obs.stop();
  });

  it("sampled request: subsystem wrappers record child spans", async () => {
    const obs = observerWith(1);
    const cache: any = { get: async () => ({ v: 1 }) };
    const db: any = { users: { findMany: async () => [{ id: 1 }] } };
    obs.attach("cache", cache);
    const wrappedDb = obs.attach("db", db);

    const handler = obs.instrument(async () => {
      await cache.get("user:1");
      await wrappedDb.users.findMany();
      return new Response("ok");
    });

    await handler(req());

    const names = obs.spans.all().map((s) => s.name);
    expect(names).toContain("cache.get");
    expect(names).toContain("db.users.findMany");
    expect(obs.transactions.size).toBe(1);
    obs.stop();
  });

  it("rate 0 still captures handler errors, with no recorded trace or crumbs", async () => {
    const obs = observerWith(0);
    const handler = obs.instrument(async () => {
      throw new Error("boom at rate 0");
    });

    await expect(handler(req())).rejects.toThrow("boom at rate 0");

    expect(obs.spans.size).toBe(0);
    expect(obs.transactions.size).toBe(0);
    expect(obs.errorLog.size).toBe(1);
    const occurrence = obs.errorLog.all()[0]!;
    expect(occurrence.message).toBe("boom at rate 0");
    expect(occurrence.breadcrumbs).toEqual([]);
    // Correlates with the x-trace-id the client would have seen.
    expect(occurrence.traceId).toBeTruthy();
    obs.stop();
  });

  it("upstream unsampled traceparent wins over local rate 1; sampled wins over rate 0", async () => {
    const traceId = "a".repeat(32);
    const spanId = "b".repeat(16);

    const obs1 = observerWith(1);
    const h1 = obs1.instrument(async () => new Response("ok"));
    await h1(req({ traceparent: `00-${traceId}-${spanId}-00` }));
    expect(obs1.spans.size).toBe(0);
    expect(obs1.transactions.size).toBe(0);
    obs1.stop();

    const obs0 = observerWith(0);
    const h0 = obs0.instrument(async () => new Response("ok"));
    const res = await h0(req({ traceparent: `00-${traceId}-${spanId}-01` }));
    expect(res.headers.get("x-trace-id")).toBe(traceId);
    expect(obs0.spans.size).toBe(1);
    expect(obs0.transactions.size).toBe(1);
    obs0.stop();
  });

  it("withSpan at rate 0 runs fn, records nothing, still captures errors", async () => {
    const obs = observerWith(0);

    const value = await obs.tracer.withSpan("job.x", {}, async (span) => {
      expect(span.sampled).toBe(false);
      span.setAttribute("k", "v");
      return 42;
    });
    expect(value).toBe(42);
    expect(obs.spans.size).toBe(0);

    await expect(
      obs.tracer.withSpan("job.y", {}, async () => {
        throw new Error("job failed");
      }),
    ).rejects.toThrow("job failed");
    expect(obs.spans.size).toBe(0);
    expect(obs.errorLog.size).toBe(1);
    obs.stop();
  });
});

describe("sqlite columnsOf memo", () => {
  const schema = {
    users: {
      id: col.id(),
      name: col.text(),
      active: col.boolean(),
      tags: col.json<string[]>(),
    },
  };

  it("find/update decode correctly on repeated use of one schema object", () => {
    const adapter = new SqliteAdapter({ path: ":memory:" } as any);
    (adapter as any).syncSchema(schema);
    for (let i = 0; i < 5; i++) {
      adapter.insert("users", schema.users as any, {
        name: "u" + i,
        active: i % 2 === 0,
        tags: ["t" + i],
      });
    }

    // First find populates the memo; later finds/updates reuse it.
    for (let round = 0; round < 3; round++) {
      const rows = adapter.find("users", schema.users as any, {} as any);
      expect(rows).toHaveLength(5);
      expect(rows[0]).toMatchObject({ name: "u0", active: true, tags: ["t0"] });
      expect(rows[1]).toMatchObject({ name: "u1", active: false, tags: ["t1"] });
    }

    const updated = adapter.update(
      "users",
      schema.users as any,
      { name: "u1" } as any,
      { active: true, tags: ["z"] },
    );
    expect(updated).toHaveLength(1);
    expect(updated[0]).toMatchObject({ name: "u1", active: true, tags: ["z"] });

    // Same schema object through a second adapter (shared memo) still works.
    const adapter2 = new SqliteAdapter({ path: ":memory:" } as any);
    (adapter2 as any).syncSchema(schema);
    adapter2.insert("users", schema.users as any, {
      name: "solo",
      active: true,
      tags: [],
    });
    expect(adapter2.find("users", schema.users as any, {} as any)).toHaveLength(1);
  });
});
