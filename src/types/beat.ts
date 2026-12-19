/**
 * BEAT integration — Yatta on top of the BEAT server (psrockstar098/BEAT).
 *
 * BEAT is a Zig KV / pub-sub / counter server speaking a binary protocol
 * (v2.2.1). This module adapts it to the seams Yatta already has:
 *
 * - {@link BeatL2CacheStore} implements `L2CacheStore`, so the L1 memory
 *   cache gets a shared, multi-process L2: `createCache({ l2Storage })`.
 * - {@link BeatClusterTransport} implements `ClusterTransport`, so the
 *   event bus fans out across processes/machines through BEAT pub/sub
 *   instead of the in-process hub or a WebSocket mesh.
 * - {@link BeatRateLimiter} is a fixed-window limiter on BEAT's atomic
 *   counters — one shared budget across every Yatta instance.
 *
 * The BEAT JS client (`beat-js`) is an OPTIONAL peer dependency: nothing
 * here imports it statically, so Yatta installs and runs without it.
 * Either pass a connected client yourself, or let {@link connectBeat}
 * load `beat-js` dynamically. Until `beat-js` is published to npm,
 * install it from the BEAT repo: `bun add ./path/to/BEAT/sdk/js`.
 *
 * Honest limits (BEAT protocol, not Yatta):
 * - Pub/sub is at-most-once. A slow subscriber is disconnected by the
 *   server rather than buffered forever; the cluster layer's dedupe
 *   window covers redelivery, and durable events still belong in the
 *   outbox (`publishDurable`), with BEAT as the doorbell.
 * - Keys ≤ 1024 bytes, values ≤ 1 MiB, TTLs are milliseconds.
 * - There is no SCAN/KEYS: `cleanupExpired()` is a no-op because BEAT
 *   expires keys itself, and `clear()` removes the keys this process
 *   wrote (plus their tag indexes), not keys written by other processes.
 */

import type { L2CacheRecord, L2CacheStore } from "./cache_queue";
import {
  parseClusterEnvelope,
  type ClusterEnvelope,
  type ClusterTransport,
} from "./bus_cluster";

/** One pub/sub delivery from a BEAT subscription. */
export interface BeatPushMessage {
  /** Per-channel sequence; a jump means a gap (resync from state). */
  seq?: number;
  /** Server epoch; changes when the server restarts. */
  epoch?: number;
  /** The published payload, decoded per the client's `decode` option. */
  message: string;
}

/** Handle returned by `subscribe`; shape varies by client version. */
export interface BeatSubscription {
  unsubscribe?: () => Promise<void> | void;
  close?: () => Promise<void> | void;
}

/**
 * The slice of the `beat-js` v2 client this module uses. Structural on
 * purpose: any object with these methods works, which is also how the
 * tests drive it without a server.
 */
export interface BeatClientLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<unknown>;
  /** Value + TTL in one round trip. Falls back to set+expire if absent. */
  setEx?(key: string, ttlMs: number, value: string): Promise<unknown>;
  del(key: string): Promise<unknown>;
  expire(key: string, ttlMs: number): Promise<unknown>;
  /**
   * Remaining TTL ms; -1 = no expiry, -2 = missing (beat-js semantics).
   * Used to keep tag indexes alive as long as their longest member:
   * BEAT `expire` overwrites, so blindly expiring the index on every
   * tagged set lets a short-TTL member shrink it below earlier
   * members and silently orphan them from `invalidateTags`.
   * Optional for structural compatibility; without it the index TTL
   * is best-effort (last writer wins).
   */
  ttl?(key: string): Promise<number>;
  incrBy(key: string, delta: number): Promise<number>;
  addSet(key: string, member: string): Promise<number>;
  delSet(key: string, member: string): Promise<unknown>;
  members(key: string): Promise<string[]>;
  publish(channel: string, message: string): Promise<unknown>;
  subscribe(
    channel: string,
    handler: (msg: BeatPushMessage) => void,
  ): Promise<BeatSubscription>;
  close(): Promise<void> | void;
}

export interface BeatOptions {
  /** A connected BEAT client. Wins over `addr`. */
  client?: BeatClientLike;
  /** `host:port` of the BEAT server. Default `127.0.0.1:5555`. */
  addr?: string;
  /**
   * Key/channel namespace inside BEAT, so several apps can share one
   * server. Default `"yatta"`. Keep it short: keys are capped at
   * 1024 bytes including the prefix.
   */
  prefix?: string;
  /** Module specifier `connectBeat` loads. Default `"beat-js"`. */
  module?: string;
}

const DEFAULT_ADDR = "127.0.0.1:5555";
const DEFAULT_PREFIX = "yatta";
/** BEAT protocol cap on a value. Refuse early with a clear error. */
export const BEAT_MAX_VALUE_BYTES = 1024 * 1024;
/** BEAT protocol cap on a key (prefix included). */
export const BEAT_MAX_KEY_BYTES = 1024;

function checkKey(key: string): void {
  // Byte length, not char length: the cap is on the wire.
  if (new TextEncoder().encode(key).length > BEAT_MAX_KEY_BYTES) {
    throw new Error(
      `BEAT key exceeds ${BEAT_MAX_KEY_BYTES} bytes (prefix included): ${key.slice(0, 64)}…`,
    );
  }
}

function checkValue(value: string): void {
  if (new TextEncoder().encode(value).length > BEAT_MAX_VALUE_BYTES) {
    throw new Error(
      `BEAT value exceeds ${BEAT_MAX_VALUE_BYTES} bytes; store large payloads in the DB/storage and cache a reference`,
    );
  }
}

/**
 * Connect to BEAT by dynamically loading the optional `beat-js` peer.
 * Throws an install hint instead of a bare module-not-found.
 */
export async function connectBeatClient(
  options: BeatOptions = {},
): Promise<BeatClientLike> {
  if (options.client) return options.client;
  const specifier = options.module ?? "beat-js";
  let mod: any;
  try {
    // Literal specifier for the default so bundlers/manifest scans see
    // the optional peer; `as string` keeps tsc from requiring it.
    mod =
      specifier === "beat-js"
        ? await import("beat-js" as string)
        : await import(specifier);
  } catch {
    throw new Error(
      `BEAT support needs the optional "beat-js" client. Install it from the BEAT repo (bun add ./path/to/BEAT/sdk/js) or pass a connected client via { client }.`,
    );
  }
  const connect = mod.connectV2 ?? mod.default?.connectV2;
  if (typeof connect !== "function") {
    throw new Error(
      `"${specifier}" does not export connectV2 — is it the BEAT JS SDK (sdk/js in psrockstar098/BEAT)?`,
    );
  }
  return (await connect({
    addr: options.addr ?? DEFAULT_ADDR,
    decode: "utf8",
  })) as BeatClientLike;
}

/* ------------------------------------------------------------------ */
/* L2 cache store                                                      */
/* ------------------------------------------------------------------ */

interface BeatCacheEnvelope<T> {
  v: T;
  /** Absolute expiry epoch ms, or null. Mirrors the BEAT TTL so an L1
   *  backfill knows the real deadline, not a fresh one. */
  exp: number | null;
  tags?: string[];
}

/**
 * Shared L2 cache on BEAT. Every Yatta process pointing at the same
 * BEAT server (and prefix) sees the same entries and the same tag
 * invalidations — the thing the SQLite L2 cannot do across machines.
 *
 * Tag index: one BEAT set per tag (`<prefix>:tag:<tag>` → member keys).
 * The set itself gets the longest TTL of its members so it cannot leak
 * forever; members that expired on their own are skipped on invalidate.
 */
export class BeatL2CacheStore implements L2CacheStore {
  private readonly client: BeatClientLike;
  private readonly prefix: string;
  /** Keys this process wrote, for `clear()` (BEAT has no SCAN). */
  private readonly written = new Set<string>();
  private readonly writtenTags = new Set<string>();

  constructor(client: BeatClientLike, prefix: string = DEFAULT_PREFIX) {
    this.client = client;
    this.prefix = prefix;
  }

  private key(k: string): string {
    const full = `${this.prefix}:cache:${k}`;
    checkKey(full);
    return full;
  }

  private tagKey(tag: string): string {
    const full = `${this.prefix}:tag:${tag}`;
    checkKey(full);
    return full;
  }

  async get<T>(key: string): Promise<L2CacheRecord<T> | null> {
    const raw = await this.client.get(this.key(key));
    if (raw === null) return null;
    let env: BeatCacheEnvelope<T>;
    try {
      env = JSON.parse(raw) as BeatCacheEnvelope<T>;
    } catch {
      // Someone else wrote this key. Treat as a miss, never crash reads.
      return null;
    }
    if (env.exp !== null && env.exp <= Date.now()) return null;
    return { value: env.v, expiresAt: env.exp, tags: env.tags };
  }

  async set<T>(
    key: string,
    value: T,
    ttlMs?: number,
    tags?: string[],
  ): Promise<void> {
    const full = this.key(key);
    const exp = ttlMs && ttlMs > 0 ? Date.now() + ttlMs : null;
    const env: BeatCacheEnvelope<T> = { v: value, exp, tags };
    const raw = JSON.stringify(env);
    checkValue(raw);
    if (ttlMs && ttlMs > 0) {
      if (this.client.setEx) await this.client.setEx(full, ttlMs, raw);
      else {
        await this.client.set(full, raw);
        await this.client.expire(full, ttlMs);
      }
    } else {
      await this.client.set(full, raw);
    }
    this.written.add(full);
    if (tags?.length) {
      await Promise.all(
        tags.map(async (tag) => {
          const tk = this.tagKey(tag);
          await this.client.addSet(tk, full);
          this.writtenTags.add(tk);
          await this.armTagIndex(tk, full, ttlMs);
        }),
      );
    }
  }

  /**
   * Keep a tag index alive at least as long as its longest-lived
   * member, never shorter. `expire` overwrites the TTL, so expiring
   * unconditionally on each tagged set lets a short-TTL member shrink
   * the index below earlier members — they stay cached but vanish
   * from `invalidateTags` (proven live against beat-zig 2.2.1).
   * With `ttl()` available: extend only when this member outlives
   * the index; a permanent member makes the index permanent by
   * recreating it (BEAT has no PERSIST), preserving current members.
   * The recreate is not atomic — a concurrent tagged set in another
   * process can lose its index entry in the gap; its cache entry
   * itself is unaffected and still expires on its own TTL.
   */
  private async armTagIndex(tk: string, full: string, ttlMs?: number): Promise<void> {
    const memberTtl = ttlMs && ttlMs > 0 ? ttlMs : null;
    if (!this.client.ttl) {
      // Best effort without ttl(): last writer wins (see BeatClientLike).
      if (memberTtl !== null) await this.client.expire(tk, memberTtl);
      return;
    }
    const indexTtl = await this.client.ttl(tk);
    if (indexTtl === -1) return; // already permanent
    if (memberTtl === null) {
      if (indexTtl === -2) return; // index vanished; nothing to arm
      const members = await this.client.members(tk);
      await this.client.del(tk);
      for (const m of members) await this.client.addSet(tk, m);
      return;
    }
    if (indexTtl === -2) {
      // Index expired between addSet and ttl(): re-add, then arm.
      await this.client.addSet(tk, full);
      await this.client.expire(tk, memberTtl);
    } else if (indexTtl < memberTtl) {
      await this.client.expire(tk, memberTtl);
    }
  }

  async delete(key: string): Promise<void> {
    const full = this.key(key);
    await this.client.del(full);
    this.written.delete(full);
  }

  async invalidateTags(tags: string[]): Promise<number> {
    let removed = 0;
    for (const tag of tags) {
      const tk = this.tagKey(tag);
      const members = await this.client.members(tk);
      if (members.length) {
        // Count only members that still existed: expired entries are
        // already gone and must not inflate the number.
        const alive = await Promise.all(
          members.map(async (m) => (await this.client.get(m)) !== null),
        );
        await Promise.all(members.map((m) => this.client.del(m)));
        removed += alive.filter(Boolean).length;
        for (const m of members) this.written.delete(m);
      }
      await this.client.del(tk);
      this.writtenTags.delete(tk);
    }
    return removed;
  }

  /**
   * BEAT expires keys server-side, so there is nothing to purge and no
   * way to count what it already removed. Always 0 — by design, not
   * a stub: the expiry work happens in the server.
   */
  async cleanupExpired(): Promise<number> {
    return 0;
  }

  /**
   * Removes every key/tag index THIS process wrote. Keys from other
   * processes sharing the prefix survive (BEAT has no SCAN/FLUSH);
   * use a fresh prefix for a hard reset.
   */
  async clear(): Promise<void> {
    const keys = [...this.written, ...this.writtenTags];
    this.written.clear();
    this.writtenTags.clear();
    await Promise.all(keys.map((k) => this.client.del(k)));
  }

  /** Does not close the shared client — {@link BeatHandle.close} does. */
  async close(): Promise<void> {}
}

/* ------------------------------------------------------------------ */
/* Cluster transport                                                   */
/* ------------------------------------------------------------------ */

/**
 * Event-bus fan-out over BEAT pub/sub. One channel per prefix; the
 * envelope JSON is the message. Inbound payloads go through the same
 * `parseClusterEnvelope` validation as the WebSocket transport, so a
 * hostile publisher on the channel cannot inject malformed events.
 */
export class BeatClusterTransport implements ClusterTransport {
  private readonly client: BeatClientLike;
  private readonly channel: string;
  private readonly subscriptions = new Set<BeatSubscription>();
  private closed = false;

  constructor(client: BeatClientLike, prefix: string = DEFAULT_PREFIX) {
    this.client = client;
    this.channel = `${prefix}:bus`;
    checkKey(this.channel);
  }

  async send(envelope: ClusterEnvelope): Promise<void> {
    const raw = JSON.stringify(envelope);
    checkValue(raw);
    await this.client.publish(this.channel, raw);
  }

  subscribe(
    handler: (envelope: ClusterEnvelope) => void | Promise<void>,
  ): () => void {
    let active = true;
    let own: BeatSubscription | null = null;
    // subscribe() is async on the client; the transport contract is
    // sync. Kick it off and guard delivery with `active` so an
    // unsubscribe that lands before the subscription resolves still
    // stops delivery (and tears the late subscription down).
    void this.client
      .subscribe(this.channel, (msg) => {
        if (!active || this.closed) return;
        let envelope: ClusterEnvelope;
        try {
          envelope = parseClusterEnvelope(JSON.parse(msg.message));
        } catch {
          return; // Not ours / malformed: drop, never throw into the client.
        }
        void Promise.resolve().then(() => handler(envelope)).catch(() => {});
      })
      .then((sub) => {
        if (!active || this.closed) {
          void Promise.resolve(sub.unsubscribe?.() ?? sub.close?.()).catch(() => {});
        } else {
          own = sub;
          this.subscriptions.add(sub);
        }
      })
      .catch(() => {
        // Connection errors surface on send(); a failed subscribe here
        // would otherwise be an unhandled rejection with no caller.
      });
    return () => {
      active = false;
      if (own) {
        this.subscriptions.delete(own);
        void Promise.resolve(own.unsubscribe?.() ?? own.close?.()).catch(() => {});
        own = null;
      }
    };
  }

  async close(): Promise<void> {
    this.closed = true;
    const subs = [...this.subscriptions];
    this.subscriptions.clear();
    await Promise.allSettled(subs.map((sub) => sub.unsubscribe?.() ?? sub.close?.()));
  }
}

/* ------------------------------------------------------------------ */
/* Rate limiter                                                        */
/* ------------------------------------------------------------------ */

export interface BeatRateLimitResult {
  allowed: boolean;
  /** Requests left in this window after this one (0 when blocked). */
  remaining: number;
  /** Epoch ms when the current window ends (approximate: window start
   *  is the first request in it, tracked client-side per key). */
  resetAt: number;
}

/**
 * Fixed-window limiter shared across instances via BEAT atomic
 * counters. One round trip per check (`INCRBY`); the window TTL is set
 * by the request that opens the window.
 *
 * Known edge: if the opener crashes between INCRBY and EXPIRE, the key
 * has no TTL and the window never resets. The next window's first
 * request re-arms EXPIRE only when it sees count 1, so a stuck key
 * stays stuck — delete `<prefix>:rl:<key>` to reset manually. This is
 * the standard INCR+EXPIRE tradeoff; BEAT has no Lua/transactions.
 */
export class BeatRateLimiter {
  private readonly client: BeatClientLike;
  private readonly prefix: string;
  private readonly windowStart = new Map<string, number>();

  constructor(client: BeatClientLike, prefix: string = DEFAULT_PREFIX) {
    this.client = client;
    this.prefix = prefix;
  }

  async check(
    key: string,
    limit: number,
    windowMs: number,
  ): Promise<BeatRateLimitResult> {
    if (!Number.isInteger(limit) || limit <= 0) {
      throw new Error(`BeatRateLimiter: limit must be a positive integer`);
    }
    if (!Number.isFinite(windowMs) || windowMs <= 0) {
      throw new Error(`BeatRateLimiter: windowMs must be positive`);
    }
    const full = `${this.prefix}:rl:${key}`;
    checkKey(full);
    const count = await this.client.incrBy(full, 1);
    const now = Date.now();
    if (count === 1) {
      this.windowStart.set(full, now);
      await this.client.expire(full, windowMs);
    }
    const start = this.windowStart.get(full) ?? now;
    // Prune stale starts so the map cannot grow without bound.
    if (this.windowStart.size > 10_000) {
      for (const [k, t] of this.windowStart) {
        if (now - t > windowMs) this.windowStart.delete(k);
      }
    }
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      resetAt: start + windowMs,
    };
  }
}

/* ------------------------------------------------------------------ */
/* One-call setup                                                      */
/* ------------------------------------------------------------------ */

export interface BeatHandle {
  client: BeatClientLike;
  /** Pass to `createCache({ l2Storage: beat.cache })`. */
  cache: BeatL2CacheStore;
  /** Pass to `attachClusterTransport(bus, beat.transport)`. */
  transport: BeatClusterTransport;
  rateLimiter: BeatRateLimiter;
  close(): Promise<void>;
}

/**
 * Connect (or adopt a client) and build all three adapters on one
 * connection. The JS client multiplexes concurrent calls on a single
 * socket, so one handle per process is the intended shape.
 *
 * ```ts
 * const beat = await createBeat({ addr: "127.0.0.1:5555" });
 * const cache = createCache({ l2Storage: beat.cache });
 * attachClusterTransport(bus, beat.transport);
 * ```
 */
export async function createBeat(
  options: BeatOptions = {},
): Promise<BeatHandle> {
  const client = await connectBeatClient(options);
  const prefix = options.prefix ?? DEFAULT_PREFIX;
  const cache = new BeatL2CacheStore(client, prefix);
  const transport = new BeatClusterTransport(client, prefix);
  const rateLimiter = new BeatRateLimiter(client, prefix);
  return {
    client,
    cache,
    transport,
    rateLimiter,
    async close() {
      await transport.close();
      await client.close();
    },
  };
}
