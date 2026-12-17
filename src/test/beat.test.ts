// BEAT adapters against an in-memory fake of the beat-js v2 client.
// The fake mirrors server semantics that matter here: TTL expiry,
// set membership, atomic counters, pub/sub fan-out to subscribers.
// The live suite at the bottom runs the same adapters against a real
// BEAT server + real beat-js; it is gated so CI without a server
// skips it cleanly:
//   YATTA_BEAT_LIVE=1 BEAT_ADDR=127.0.0.1:5555 \
//   BEAT_JS_MODULE=/path/to/BEAT/sdk/js/src/protocol.js \
//   bun test src/test/beat.test.ts
// BEAT_JS_MODULE is only needed while beat-js is not installed as a
// package (not on npm yet); omit it once `bun add beat-js` works.
import { describe, expect, test } from "bun:test";
import {
  BeatClusterTransport,
  BeatL2CacheStore,
  BeatRateLimiter,
  connectBeatClient,
  createBeat,
  type BeatClientLike,
  type BeatPushMessage,
} from "../types/beat";
import { createCache } from "../types/cache_queue";
import type { ClusterEnvelope } from "../types/bus_cluster";

class FakeBeat implements BeatClientLike {
  kv = new Map<string, { value: string; exp: number | null }>();
  sets = new Map<string, Set<string>>();
  counters = new Map<string, number>();
  /** Expiry for set/counter keys (kv entries carry their own). */
  exps = new Map<string, number>();
  subs = new Map<string, Set<(m: BeatPushMessage) => void>>();
  closed = false;
  private seq = 0;

  private alive(key: string) {
    const e = this.kv.get(key);
    if (e && e.exp !== null && e.exp <= Date.now()) {
      this.kv.delete(key);
      return undefined;
    }
    return e;
  }
  async get(key: string) {
    return this.alive(key)?.value ?? null;
  }
  async set(key: string, value: string) {
    this.kv.set(key, { value, exp: null });
  }
  async setEx(key: string, ttlMs: number, value: string) {
    this.kv.set(key, { value, exp: Date.now() + ttlMs });
  }
  async del(key: string) {
    this.kv.delete(key);
    this.sets.delete(key);
    this.counters.delete(key);
    this.exps.delete(key);
  }
  async expire(key: string, ttlMs: number) {
    const e = this.alive(key);
    if (e) e.exp = Date.now() + ttlMs;
    else if (this.sets.has(key) || this.counters.has(key))
      this.exps.set(key, Date.now() + ttlMs);
  }
  async ttl(key: string) {
    const e = this.alive(key);
    if (e) return e.exp === null ? -1 : Math.max(0, e.exp - Date.now());
    if (!this.sets.has(key) && !this.counters.has(key)) return -2;
    const exp = this.exps.get(key);
    if (exp === undefined) return -1;
    if (exp <= Date.now()) {
      await this.del(key);
      return -2;
    }
    return exp - Date.now();
  }
  async incrBy(key: string, delta: number) {
    const next = (this.counters.get(key) ?? 0) + delta;
    this.counters.set(key, next);
    return next;
  }
  async addSet(key: string, member: string) {
    let s = this.sets.get(key);
    if (!s) this.sets.set(key, (s = new Set()));
    const before = s.size;
    s.add(member);
    return s.size - before;
  }
  async delSet(key: string, member: string) {
    this.sets.get(key)?.delete(member);
  }
  async members(key: string) {
    if ((await this.ttl(key)) === -2) return [];
    return [...(this.sets.get(key) ?? [])];
  }
  async publish(channel: string, message: string) {
    const msg = { seq: ++this.seq, message };
    for (const h of this.subs.get(channel) ?? []) h(msg);
    return this.subs.get(channel)?.size ?? 0;
  }
  async subscribe(channel: string, handler: (m: BeatPushMessage) => void) {
    let s = this.subs.get(channel);
    if (!s) this.subs.set(channel, (s = new Set()));
    s.add(handler);
    return {
      unsubscribe: async () => {
        s.delete(handler);
      },
    };
  }
  async close() {
    this.closed = true;
  }
}

describe("BeatL2CacheStore", () => {
  test("round-trips value, expiry and tags", async () => {
    const store = new BeatL2CacheStore(new FakeBeat());
    await store.set("user:1", { name: "Dominic" }, 60_000, ["users"]);
    const hit = await store.get<{ name: string }>("user:1");
    expect(hit?.value).toEqual({ name: "Dominic" });
    expect(hit?.tags).toEqual(["users"]);
    expect(hit!.expiresAt!).toBeGreaterThan(Date.now());
    expect(await store.get("missing")).toBeNull();
  });

  test("expired entries read as miss", async () => {
    const store = new BeatL2CacheStore(new FakeBeat());
    await store.set("k", "v", 1);
    await Bun.sleep(5);
    expect(await store.get("k")).toBeNull();
  });

  test("invalidateTags removes members and counts only live ones", async () => {
    const fake = new FakeBeat();
    const store = new BeatL2CacheStore(fake);
    await store.set("a", 1, 60_000, ["t"]);
    await store.set("b", 2, 1, ["t"]);
    await store.set("c", 3, 60_000, ["other"]);
    await Bun.sleep(5);
    expect(await store.invalidateTags(["t"])).toBe(1);
    expect(await store.get("a")).toBeNull();
    expect((await store.get<number>("c"))?.value).toBe(3);
  });

  test("short-TTL member does not shrink the tag index", async () => {
    // Regression (proven live on beat-zig 2.2.1): expire overwrites,
    // so arming the index on every set orphaned long-TTL members.
    const store = new BeatL2CacheStore(new FakeBeat());
    await store.set("long", 1, 60_000, ["t"]);
    await store.set("short", 2, 1, ["t"]);
    await Bun.sleep(5);
    expect(await store.invalidateTags(["t"])).toBe(1);
    expect(await store.get("long")).toBeNull();
  });

  test("permanent member makes a TTL'd tag index permanent", async () => {
    const fake = new FakeBeat();
    const store = new BeatL2CacheStore(fake);
    await store.set("temp", 1, 60_000, ["t"]);
    await store.set("forever", 2, undefined, ["t"]);
    expect(await fake.ttl("yatta:tag:t")).toBe(-1);
    expect(await store.invalidateTags(["t"])).toBe(2);
    expect(await store.get("forever")).toBeNull();
  });

  test("foreign garbage at the key is a miss, not a crash", async () => {
    const fake = new FakeBeat();
    const store = new BeatL2CacheStore(fake);
    await fake.set("yatta:cache:k", "not json");
    expect(await store.get("k")).toBeNull();
  });

  test("clear removes own keys, cleanupExpired is server-side 0", async () => {
    const fake = new FakeBeat();
    const store = new BeatL2CacheStore(fake);
    await store.set("a", 1);
    await fake.set("other-app:key", "keep");
    await store.clear();
    expect(await store.get("a")).toBeNull();
    expect(await fake.get("other-app:key")).toBe("keep");
    expect(await store.cleanupExpired()).toBe(0);
  });

  test("oversized value and key are refused with clear errors", async () => {
    const store = new BeatL2CacheStore(new FakeBeat());
    await expect(store.set("k", "x".repeat(1024 * 1024))).rejects.toThrow(
      /exceeds/,
    );
    await expect(store.get("k".repeat(2000))).rejects.toThrow(/exceeds/);
  });

  test("plugs into createCache as shared L2", async () => {
    const fake = new FakeBeat();
    const a = createCache({ l2Storage: new BeatL2CacheStore(fake) });
    const b = createCache({ l2Storage: new BeatL2CacheStore(fake) });
    await a.set<{ n: number }>("shared", { n: 42 });
    expect(await b.get<{ n: number }>("shared")).toEqual({ n: 42 });
  });
});

describe("BeatClusterTransport", () => {
  const envelope = (data: unknown): ClusterEnvelope => ({
    eventId: "evt-1",
    event: "user.registered",
    data,
    origin: "worker-1",
    sentAt: Date.now(),
  });

  test("delivers envelopes between transports on one server", async () => {
    const fake = new FakeBeat();
    const t1 = new BeatClusterTransport(fake);
    const t2 = new BeatClusterTransport(fake);
    const got: ClusterEnvelope[] = [];
    const unsub = t2.subscribe((e) => {
      got.push(e);
    });
    await Bun.sleep(1); // let async subscribe land
    await t1.send(envelope({ id: 7 }));
    expect(got).toHaveLength(1);
    expect(got[0]!.data).toEqual({ id: 7 });
    unsub();
    await t1.send(envelope({ id: 8 }));
    expect(got).toHaveLength(1);
  });

  test("malformed channel traffic is dropped, not thrown", async () => {
    const fake = new FakeBeat();
    const t = new BeatClusterTransport(fake);
    const got: ClusterEnvelope[] = [];
    t.subscribe((e) => {
      got.push(e);
    });
    await Bun.sleep(1);
    await fake.publish("yatta:bus", "garbage{");
    await fake.publish("yatta:bus", JSON.stringify({ event: "*" }));
    expect(got).toHaveLength(0);
  });

  test("different prefixes do not cross-talk", async () => {
    const fake = new FakeBeat();
    const a = new BeatClusterTransport(fake, "app-a");
    const b = new BeatClusterTransport(fake, "app-b");
    const got: ClusterEnvelope[] = [];
    b.subscribe((e) => {
      got.push(e);
    });
    await Bun.sleep(1);
    await a.send(envelope(1));
    expect(got).toHaveLength(0);
  });
});

describe("BeatRateLimiter", () => {
  test("allows up to the limit, then blocks, shared across instances", async () => {
    const fake = new FakeBeat();
    const r1 = new BeatRateLimiter(fake);
    const r2 = new BeatRateLimiter(fake);
    expect((await r1.check("ip:1", 2, 60_000)).allowed).toBe(true);
    const second = await r2.check("ip:1", 2, 60_000);
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);
    expect((await r1.check("ip:1", 2, 60_000)).allowed).toBe(false);
    expect((await r1.check("ip:2", 2, 60_000)).allowed).toBe(true);
  });

  test("rejects nonsense limits", async () => {
    const r = new BeatRateLimiter(new FakeBeat());
    await expect(r.check("k", 0, 1000)).rejects.toThrow(/limit/);
    await expect(r.check("k", 1, 0)).rejects.toThrow(/windowMs/);
  });
});

describe("createBeat / connectBeatClient", () => {
  test("one handle builds all adapters and closes the client", async () => {
    const fake = new FakeBeat();
    const beat = await createBeat({ client: fake, prefix: "app" });
    await beat.cache.set("k", "v");
    expect((await beat.cache.get<string>("k"))?.value).toBe("v");
    await beat.close();
    expect(fake.closed).toBe(true);
  });

  test("missing beat-js gives an install hint, not module-not-found", async () => {
    await expect(
      connectBeatClient({ module: "beat-js-definitely-not-installed" }),
    ).rejects.toThrow(/optional "beat-js" client/);
  });
});

/* ------------------------------------------------------------------ */
/* Live BEAT proof (opt-in, see header)                                */
/* ------------------------------------------------------------------ */

const liveEnabled = process.env.YATTA_BEAT_LIVE === "1";
const liveDescribe = liveEnabled ? describe : describe.skip;

liveDescribe("live BEAT server via real beat-js", () => {
  const addr = process.env.BEAT_ADDR ?? "127.0.0.1:5555";
  const moduleSpec = process.env.BEAT_JS_MODULE;
  // Unique prefix per run: leftover keys from a crashed run can never
  // make this one pass (or fail) for the wrong reason.
  const prefix = `yatta-live-${process.pid}-${Date.now()}`;
  const opts = { addr, prefix, ...(moduleSpec ? { module: moduleSpec } : {}) };

  async function waitFor(cond: () => boolean, what: string) {
    for (let i = 0; i < 200 && !cond(); i++) await Bun.sleep(25);
    if (!cond()) throw new Error(`timed out waiting for ${what}`);
  }

  test("cache: set/get/TTL/tags/clear shared across two handles", async () => {
    const a = await createBeat(opts);
    const b = await createBeat(opts);
    try {
      await a.cache.set("user:1", { name: "Dominic" }, 60_000, ["users"]);
      const hit = await b.cache.get<{ name: string }>("user:1");
      expect(hit?.value).toEqual({ name: "Dominic" });
      expect(hit?.tags).toEqual(["users"]);
      expect(hit!.expiresAt!).toBeGreaterThan(Date.now());
      expect(await b.cache.get("missing")).toBeNull();

      // Server-side TTL: entry is gone after it lapses, no cleanup call.
      await a.cache.set("short", "v", 150);
      expect((await b.cache.get<string>("short"))?.value).toBe("v");
      await Bun.sleep(400);
      expect(await b.cache.get("short")).toBeNull();

      // Tag invalidation from the other handle removes the member.
      await a.cache.set("user:2", { name: "Two" }, 60_000, ["users"]);
      expect(await b.cache.invalidateTags(["users"])).toBe(2);
      expect(await a.cache.get("user:1")).toBeNull();
      expect(await a.cache.get("user:2")).toBeNull();

      // Regression: a short-TTL member must not shrink the tag index
      // below a long-TTL member (expire overwrites on the server).
      await a.cache.set("long", 1, 60_000, ["mix"]);
      await a.cache.set("blink", 2, 120, ["mix"]);
      await Bun.sleep(350);
      expect(await b.cache.invalidateTags(["mix"])).toBe(1);
      expect(await b.cache.get("long")).toBeNull();
      // A permanent member makes the index permanent, not TTL'd.
      await a.cache.set("temp", 1, 60_000, ["perm"]);
      await a.cache.set("forever", 2, undefined, ["perm"]);
      expect(await b.cache.invalidateTags(["perm"])).toBe(2);
      expect(await b.cache.get("forever")).toBeNull();

      // clear() removes this process's keys (incl. tag indexes).
      await a.cache.set("own", 1, 60_000, ["t"]);
      await a.cache.clear();
      expect(await b.cache.get("own")).toBeNull();
      expect(await a.cache.cleanupExpired()).toBe(0);
    } finally {
      await a.close();
      await b.close();
    }
  }, 30_000);

  test("cluster transport: publish/subscribe across two handles", async () => {
    const a = await createBeat(opts);
    const b = await createBeat(opts);
    try {
      const got: ClusterEnvelope[] = [];
      const unsub = b.transport.subscribe((e) => {
        got.push(e);
      });
      // subscribe() is fire-and-forget by contract; give the real
      // subscription a moment to land before publishing.
      await Bun.sleep(250);
      await a.transport.send({
        eventId: `live-${Date.now()}`,
        event: "user.registered",
        data: { id: 7 },
        origin: "worker-1",
        sentAt: Date.now(),
      });
      await waitFor(() => got.length === 1, "cluster envelope delivery");
      expect(got[0]!.event).toBe("user.registered");
      expect(got[0]!.data).toEqual({ id: 7 });
      unsub();
      await Bun.sleep(100);
      await a.transport.send({
        eventId: `live-${Date.now()}-2`,
        event: "user.registered",
        data: { id: 8 },
        origin: "worker-1",
        sentAt: Date.now(),
      });
      await Bun.sleep(300);
      expect(got).toHaveLength(1);
    } finally {
      await a.close();
      await b.close();
    }
  }, 30_000);

  test("rate limiter: shared allow/deny and window reset", async () => {
    const a = await createBeat(opts);
    const b = await createBeat(opts);
    try {
      expect((await a.rateLimiter.check("ip:1", 2, 600)).allowed).toBe(true);
      const second = await b.rateLimiter.check("ip:1", 2, 600);
      expect(second.allowed).toBe(true);
      expect(second.remaining).toBe(0);
      const denied = await a.rateLimiter.check("ip:1", 2, 600);
      expect(denied.allowed).toBe(false);
      expect(denied.remaining).toBe(0);
      expect(denied.resetAt).toBeGreaterThan(Date.now());
      // Window lapses server-side; next check opens a fresh one.
      await Bun.sleep(900);
      expect((await b.rateLimiter.check("ip:1", 2, 600)).allowed).toBe(true);
    } finally {
      await a.close();
      await b.close();
    }
  }, 30_000);
});
