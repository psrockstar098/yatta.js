// Regression tests for the 2026-12-17 audit fixes: concurrent
// rate-limit bursts, token-consume race, terminal JobTracker,
// mount-cycle stack overflow, concurrent ctx.json().
import { describe, expect, test } from "bun:test";
import { createAPI } from "../types/api";
import { createRateLimit } from "../func/ratelimit";
import {
  GranularRateLimiter,
  MemoryAuthStore,
  MemoryRateLimitStore,
} from "../types/auth";
import { createRealtime } from "../types/realtime";

describe("rate limiters under concurrent burst", () => {
  test("general middleware: fresh bucket admits exactly the limit", async () => {
    const api = createAPI();
    api.use(
      createRateLimit({
        limit: 5,
        windowSec: 60,
        getClientIp: () => "1.2.3.4",
      }),
    );
    api.get("/x", () => new Response("ok"));
    const results = await Promise.all(
      Array.from({ length: 50 }, () =>
        api.handle(new Request("http://localhost/x"), {}),
      ),
    );
    const ok = results.filter((r) => r.status === 200).length;
    const blocked = results.filter((r) => r.status === 429).length;
    expect(ok).toBe(5);
    expect(blocked).toBe(45);
  });

  test("auth limiter: 50 concurrent failures engage the lockout", async () => {
    const limiter = new GranularRateLimiter(new MemoryRateLimitStore(), {
      login: { maxAttempts: 5, windowSec: 60, lockoutSec: 60 },
    } as any);
    await Promise.all(
      Array.from({ length: 50 }, () =>
        limiter.recordFailure("login", "1.2.3.4", "victim@example.com"),
      ),
    );
    await expect(
      limiter.assertAllowed("login", "1.2.3.4", "victim@example.com"),
    ).rejects.toThrow(/Locked out/);
  });
});

describe("single-use token consume race", () => {
  test("two concurrent consumes: exactly one wins", async () => {
    const store = new MemoryAuthStore();
    const user = await store.createUser({
      email: "a@example.com",
      passwordHash: null,
      roles: [],
    } as any);
    await store.createToken({
      id: "tok-1",
      userId: user.id,
      type: "magic_link",
      tokenHash: "hash-1",
      expiresAt: new Date(Date.now() + 60_000),
    } as any);
    const [a, b] = await Promise.all([
      store.consumeToken("hash-1", "magic_link"),
      store.consumeToken("hash-1", "magic_link"),
    ]);
    expect([a, b].filter(Boolean)).toHaveLength(1);
  });
});

describe("JobTracker terminal states", () => {
  test("completed job cannot be paused, failed or resurrected", () => {
    const realtime = createRealtime();
    realtime.bindServer({ publish: () => {} } as any);
    const job = realtime.job("job-terminal");
    job.start();
    job.done({ ok: true });
    job.pause();
    expect(job.state.status).toBe("completed");
    job.fail("late failure");
    expect(job.state.status).toBe("completed");
    job.resume();
    expect(job.state.status).toBe("completed");
    job.cancel();
    expect(job.state.status).toBe("completed");
  });
});

describe("api router hardening", () => {
  test("empty-prefix mount cycle does not overflow the stack", () => {
    const a = createAPI();
    const b = createAPI();
    a.get("/a", () => new Response("a"));
    a.mount("", b as any);
    b.mount("", a as any);
    const allowed = a.getAllowedMethodsForPath("/a");
    expect(allowed.has("GET")).toBe(true);
  });

  test("concurrent ctx.json() calls share one body read", async () => {
    const api = createAPI();
    api.post("/echo", async (ctx) => {
      const [one, two] = await Promise.all([ctx.json(), ctx.json()]);
      return Response.json({ one, two });
    });
    const res = await api.handle(
      new Request("http://localhost/echo", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ n: 42 }),
      }),
      {},
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ one: { n: 42 }, two: { n: 42 } });
  });
});
