import { describe, it, expect } from "bun:test";

import { createAPI } from "../types/api";

/*
 * rateLimit() with a limit that is not a number.
 *
 * The check is `bucket.count > maxRequests`, and `count > NaN` is false — so a NaN did
 * not fail the limit, it removed it. Every request was answered 200 and the limiter
 * never fired.
 *
 * This is the fourth time a guard in this codebase has been written so that a
 * non-finite value selects "no limit" rather than raising: `maxSize: NaN` in storage,
 * `ttl: NaN` in the cache, `ttlMs: NaN` in the L2 store, and now this. The common
 * source is `Number(process.env.X)` with the variable unset, which is how a limit
 * reaches a framework at all.
 */

function app(maxRequests: number, windowMs: number) {
  const api = createAPI();
  api.get("/x", () => new Response("ok"));
  api.rateLimit({ maxRequests, windowMs });
  return api;
}

const statuses = async (api: ReturnType<typeof app>, times = 6) => {
  const out: number[] = [];
  for (let i = 0; i < times; i++) {
    out.push((await api.handle(new Request("http://localhost/x"), {})).status);
  }
  return out;
};

describe("rateLimit refuses a limit that is not a number", () => {
  it("throws for a NaN maxRequests rather than removing the limit", () => {
    // The finding. Measured before the fix: six requests, six 200s, no 429 ever.
    expect(() => app(Number(process.env.YATTA_TEST_UNSET_MAX), 60_000)).toThrow(TypeError);
    expect(() => app(Number("nope"), 60_000)).toThrow(/maxRequests/);
  });

  it("throws for Infinity", () => {
    expect(() => app(Infinity, 60_000)).toThrow(/finite/);
  });

  it("throws for a NaN window", () => {
    expect(() => app(2, Number(process.env.YATTA_TEST_UNSET_WINDOW))).toThrow(/windowMs/);
  });

  it("still rejects zero and negative values", () => {
    // Zero is not a limit, and `windowMs: 0` resets the bucket every millisecond, so
    // the count never accumulates — the same "no limit" outcome by a different route.
    expect(() => app(0, 60_000)).toThrow(/maxRequests/);
    expect(() => app(-1, 60_000)).toThrow(/maxRequests/);
    expect(() => app(2, 0)).toThrow(/windowMs/);
    expect(() => app(2, -1)).toThrow(/windowMs/);
  });

  it("accepts a real limit and still enforces it", async () => {
    const result = await statuses(app(2, 60_000));

    expect(result.slice(0, 2)).toEqual([200, 200]);
    expect(result.slice(2)).toEqual([429, 429, 429, 429]);
  });

  it("answers 429 with a Retry-After header", async () => {
    const api = app(1, 60_000);

    expect((await api.handle(new Request("http://localhost/x"), {})).status).toBe(200);

    const limited = await api.handle(new Request("http://localhost/x"), {});
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("counts per key, so one client cannot exhaust another's budget", async () => {
    const api = createAPI();
    api.get("/x", () => new Response("ok"));
    api.rateLimit({ maxRequests: 1, windowMs: 60_000, getKey: (ctx) => ctx.req.headers.get("x-key") ?? "none" });

    const first = await api.handle(new Request("http://localhost/x", { headers: { "x-key": "a" } }), {});
    const second = await api.handle(new Request("http://localhost/x", { headers: { "x-key": "b" } }), {});

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
  });

  it("lets the window elapse and start a new bucket", async () => {
    const api = app(1, 30);

    expect((await api.handle(new Request("http://localhost/x"), {})).status).toBe(200);
    expect((await api.handle(new Request("http://localhost/x"), {})).status).toBe(429);

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect((await api.handle(new Request("http://localhost/x"), {})).status).toBe(200);
  });
});

describe("rateLimit cannot be expanded past its key cap by forged keys", () => {
  /*
   * With trustProxy opted into, the key comes from `X-Forwarded-For`, which is client-controlled
   * on any direct-to-internet deployment: every forged value is a brand-new key, and
   * a new key is a brand-new bucket. The cleanup that controlled map growth was
   * gated on `buckets.size > 10000` — a threshold an attacker never has to let the
   * map cross, and, once crossed with all-live buckets, an O(n) scan per request
   * that deletes nothing. Both directions: unbounded memory, or a full scan per
   * request during the attack that triggered it.
   *
   * The cap redirects new keys to one shared bucket instead of minting another. Its
   * observable effect here: beyond the cap, forged keys land in a bucket whose
   * budget is finite, so they start seeing 429s — which the uncapped version never
   * produces for a fresh key, no matter how many keys arrive.
   */

  function cappedApp() {
    const api = createAPI();
    api.get("/x", () => new Response("ok"));
    // Forged keys now require the explicit trustProxy opt-in (audit
    // 2026-12-11: the default key is the peer address, and XFF is
    // ignored). trustedProxyCount: 0 makes the single header value the
    // key, which is exactly the attacker-minted-key scenario the cap
    // exists for.
    api.rateLimit({ maxRequests: 2, windowMs: 60_000, maxKeys: 2, trustProxy: true, trustedProxyCount: 0 });
    return api;
  }

  it("shares one bucket among new keys once the cap is reached", async () => {
    const api = cappedApp();
    // handle() is sync-propagating (Response | Promise<Response>), so
    // await it rather than chaining .then off the result.
    const req = async (key: string) =>
      (
        await api.handle(
          new Request("http://localhost/x", { headers: { "x-forwarded-for": key } }),
          {},
        )
      ).status;

    // Two live keys are allowed their own buckets; the flow below reaches the
    // shared fallback via Keys past the cap, and the shared budget runs out.
    const statuses = [
      await req("a"), // a1: a's own bucket 1
      await req("a"), // a2: a's own bucket 2
      await req("c"), // c: the second key takes the last own slot
      await req("c"), // c2: c's own bucket 2
      await req("d"), // d: past the cap -> shared bucket, count 1
      await req("g"), // g: shared again, count 2
      await req("h"), // h: shared, count 3 -> 429
    ];

    expect(statuses).toEqual([200, 200, 200, 200, 200, 200, 429]);

    // That shared bucket is a real limiter, not a bypass: h has no budget of its own.
    expect(await req("h")).toBe(429);
  });

  it("is not tripped by non-numeric caps either", () => {
    // Same NaN discipline as maxRequests and windowMs: a cap that skips validation
    // is the fourth undefended boundary in this engine.
    const api = createAPI();
    api.get("/x", () => new Response("ok"));
    expect(() =>
      api.rateLimit({
        maxRequests: 2,
        windowMs: 60_000,
        maxKeys: Number(process.env.YATTA_TEST_UNSET_MAXKEYS),
      }),
    ).toThrow(/maxKeys/);
  });
});