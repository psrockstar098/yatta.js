// BEAT adapters against an in-memory fake of the beat-js v2 client.
// The fake mirrors server semantics that matter here: TTL expiry,
// set membership, atomic counters, pub/sub fan-out to subscribers.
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
  }
  async expire(key: string, ttlMs: number) {
    const e = this.alive(key);
    if (e) e.exp = Date.now() + ttlMs;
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
