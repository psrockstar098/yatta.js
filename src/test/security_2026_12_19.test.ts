import { describe, it, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { GranularRateLimiter, MemoryRateLimitStore } from "../types/auth";
import { BeatClusterTransport } from "../types/beat";
import { createIpRateLimiter } from "../func/ip_rate_limit";

describe("2026-12-19 security regressions", () => {
  it("parallel credential attempts cannot all pass the lockout gate", async () => {
    const limiter = new GranularRateLimiter(new MemoryRateLimitStore(), {
      login: { maxAttempts: 5, windowSec: 60, lockoutSec: 60 },
    } as any);
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, () => limiter.acquireAttempt("login", "1.2.3.4", "a@b.c")),
    );
    const granted = results.filter((r) => r.status === "fulfilled");
    expect(granted.length).toBeLessThanOrEqual(5);
    for (const r of granted) if (r.status === "fulfilled") r.value();
    // Chain/in-flight maps do not retain attacker keys after release.
    expect((limiter as any).inFlight.size).toBe(0);
  });

  it("scaffold has no unauthenticated telemetry/issues aliases", () => {
    const cli = readFileSync(new URL("../cli.ts", import.meta.url), "utf8");
    expect(cli).not.toContain('api.get("/telemetry"');
    expect(cli).not.toContain('api.get("/issues"');
    expect(cli).not.toContain('"/_yatta/api/telemetry", ctx.req.url');
  });

  it("BEAT transport: second subscribe does not leak or cross-teardown", async () => {
    const subs: any[] = [];
    const fake: any = {
      publish: async () => {},
      subscribe: async (_ch: string, _h: any) => {
        const sub = { closed: false, unsubscribe: async () => { sub.closed = true; } };
        subs.push(sub);
        return sub;
      },
    };
    const t = new BeatClusterTransport(fake);
    const off1 = t.subscribe(() => {});
    const off2 = t.subscribe(() => {});
    await Bun.sleep(10);
    off1();
    await Bun.sleep(10);
    expect(subs[0].closed).toBe(true);
    expect(subs[1].closed).toBe(false);
    off2();
    await Bun.sleep(10);
    expect(subs[1].closed).toBe(true);
    await t.close();
  });

  it("ip rate limiter rejects invalid config instead of never/always limiting", () => {
    expect(() => createIpRateLimiter({ limit: NaN, windowMs: 1000 })).toThrow();
    expect(() => createIpRateLimiter({ limit: 5, windowMs: 0 })).toThrow();
  });
});
