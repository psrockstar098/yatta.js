// General rate-limit middleware for the onion pipeline (`api.use()`).
//
// This is the general limiter, not the auth limiter. Auth keeps its own
// attempt limits (login, signup, magic link, passkey) with lockouts, and
// this middleware does not touch them. Use this one for ordinary routes
// and for endpoints the codebase flags as unprotected, like /oauth/token.
//
// How a request is judged, in plain terms:
//   - One bucket per route, per client. The route is part of every key, so
//     exhausting one route never affects another. Parameter segments are
//     collapsed (`/users/100` and `/users/101` share the `/users/:param`
//     bucket) — keying on the raw pathname let an attacker mint a fresh
//     bucket per id. See collapseRouteParams.
//   - By default the client is its IP address. When an authenticated user
//     is known (see `userId`, below) that user gets a second, separate
//     bucket, checked as well. A request must pass every bucket that
//     applies to it; a blocked request consumes none of the buckets that
//     passed, so one dimension's limit cannot drain another's.
//   - Limits are fixed windows: a bucket allows `limit` requests, then
//     refuses until its window ends. There is no sliding window and no
//     lockout that a stranger can trigger against a victim's account.
//
// Escalating penalties, stated plainly:
//   - A "violation" is one window in which a key went over its limit.
//     Further over-limit requests in that same window do not add more
//     violations, so a single burst cannot jump a key to the harshest
//     treatment in one go.
//   - 0-2 violations: the normal limit and window.
//   - 3-5 violations: the limit is halved (never below 1) and the window
//     is doubled.
//   - 6 or more violations: the limit is 1 per window and the window is
//     four times the base window.
//   - A full window with no violation removes one violation, so good
//     behaviour restores normal treatment. Nothing here ever sets a limit
//     of zero: a degraded key is slowed, never silenced outright, and no
//     account is ever locked out by this middleware.
//
// Cluster-wide limiting: counters live behind `RateLimitStore`, the same
// get/set/delete shape with a TTL that the auth attempt store uses. The
// default is in-memory and single-process. For more than one process,
// supply a store backed by storage every process can see (the same
// pattern as a custom auth or OAuth store); the middleware itself does
// not need to change. Note the honest limit of that setup: check-then-
// increment through get/set is not atomic, so under heavy concurrent
// load a shared store can admit a few requests past the limit. A store
// with an atomic increment avoids that. Within one process the
// middleware serializes judge+increment per bucket key (see
// acquireBuckets), so the in-memory default is exact even under a
// concurrent burst on a fresh bucket — it was not before: every
// concurrent request read "no record" and minted its own counter.
//
// Trusted proxies: by default forwarded headers are ignored completely.
// A client that can set `x-forwarded-for` on a direct connection would
// otherwise mint a fresh bucket per request and walk past any per-IP
// limit. Only when `trustProxy` is set does the middleware read those
// headers, and then it counts back from the right-hand end of
// `x-forwarded-for` past `trustedProxyCount` entries, exactly as auth
// does — the leftmost entry is the one the client wrote, so it is never
// trusted. The peer address (from `getClientIp`, or from the peer
// address recorded at the edge) is the base address in both cases.
//
// `cf-connecting-ip` and `x-real-ip` carry a single value, so no
// right-to-left counting can apply to them the way it does to
// `x-forwarded-for` — they are taken as-is when `trustProxy` is set,
// which is only safe behind a proxy that sets them itself (Cloudflare
// does). Never enable `trustProxy` on an app clients can reach directly:
// a direct client can mint arbitrary buckets through any of these headers.

import type { Context, Middleware } from "../types/api";
import { peerAddress } from "./peer";

// One bucket's counter. `violations` and `violationWindow` carry the
// escalation state; `count` and `resetAt` carry the current window.
export interface RateLimitCounter {
  count: number;
  resetAt: number;
  violations: number;
  // The `resetAt` of the window in which a violation was already counted,
  // so later over-limit requests in that window do not count again.
  violationWindow?: number;
}

// Pluggable counter store, modelled on the auth attempt store: get, set
// with a TTL in seconds, delete. `size` is optional and only the
// in-memory store provides it; it backs the key cap (see below).
export interface RateLimitStore {
  get(key: string): Promise<RateLimitCounter | null>;
  set(key: string, data: RateLimitCounter, ttlSec: number): Promise<void>;
  delete(key: string): Promise<void>;
  size?(): number | Promise<number>;
}

// In-memory default. Entries expire lazily on read, and expired entries
// are swept on write at most once a minute, so no timer has to be
// cleaned up and no work happens after shutdown.
export class MemoryRateLimitStore implements RateLimitStore {
  private store = new Map<string, { data: RateLimitCounter; expires: number }>();
  private lastSweep = 0;

  // Synchronous core: the operations are plain Map work, so the
  // middleware's memory-store fast path judges and increments in one
  // synchronous section — atomic without the per-bucket promise
  // chains the async store path needs. The async interface methods
  // delegate here, so both paths share one implementation.
  getSync(key: string): RateLimitCounter | null {
    const item = this.store.get(key);
    if (!item) return null;
    if (item.expires < Date.now()) {
      this.store.delete(key);
      return null;
    }
    return item.data;
  }

  setSync(key: string, data: RateLimitCounter, ttlSec: number): void {
    const now = Date.now();
    this.store.set(key, { data, expires: now + ttlSec * 1000 });
    if (now - this.lastSweep >= 60_000) {
      this.lastSweep = now;
      for (const [k, item] of this.store.entries()) {
        if (item.expires < now) this.store.delete(k);
      }
    }
  }

  deleteSync(key: string): void {
    this.store.delete(key);
  }

  async get(key: string): Promise<RateLimitCounter | null> {
    return this.getSync(key);
  }

  async set(key: string, data: RateLimitCounter, ttlSec: number): Promise<void> {
    this.setSync(key, data, ttlSec);
  }

  async delete(key: string): Promise<void> {
    this.deleteSync(key);
  }

  size(): number {
    return this.store.size;
  }
}

// One route's limit and window. `windowSec` is seconds; the existing
// `api.rateLimit` uses milliseconds, so do not copy numbers across.
export interface RateLimitRule {
  limit: number;
  windowSec: number;
}

export interface RateLimitOptions {
  // Defaults: 100 requests per 60 seconds, per IP, per route.
  limit?: number;
  windowSec?: number;
  // Per-route overrides, keyed by path ("/oauth/token"). Keys are
  // normalised the same way request paths are, so a trailing slash or
  // different casing in the override still matches the route it names.
  // An override replaces the default rule for that route only.
  routes?: Record<string, RateLimitRule>;
  store?: RateLimitStore;
  // Cap on distinct keys that may hold their own bucket. Past it, new
  // keys share one fallback bucket per route and dimension instead of
  // growing the store without bound — the same guard the existing
  // `api.rateLimit` has, for the same forged-header reason. Defaults
  // to 100,000. Only enforced by stores that report a size; a custom
  // store without one owns its own eviction through the TTL.
  maxKeys?: number;
  // Proxy trust. Off by default: forwarded headers are ignored.
  trustProxy?: boolean;
  // How many proxies in front of this process are trusted to append to
  // `x-forwarded-for`. Defaults to 1. See the header comment above.
  trustedProxyCount?: number;
  // Resolves the peer address, e.g. `(req) => server.requestIP(req)?.address`
  // under Bun. Falls back to the peer address recorded at the edge.
  getClientIp?: (req: Request) => string | undefined;
  // Which dimensions get their own bucket, in addition to the route
  // that is always part of the key. Defaults: IP only. Add "user" to
  // also limit per authenticated user, across IPs.
  dimensions?: Array<"ip" | "user">;
  // Resolves the user id for the per-user bucket. Default: the auth
  // middleware's `ctx.state.user` (a string id, or an object with an
  // `id`), else `ctx.state.userId`. A request with no user simply has
  // no per-user bucket; it is not put in a shared "anonymous" bucket,
  // because that would let one anonymous client spend everyone's quota.
  userId?: (ctx: Context) => string | undefined;
  // Escalation tuning. `violationsPerLevel` is how many violations move
  // a key one penalty level stricter; `maxLevel` caps it. Defaults 3
  // and 2, giving the policy stated in the header comment.
  escalation?: { violationsPerLevel?: number; maxLevel?: number };
  // Called when a request is refused, for logging or metrics. It must
  // never throw into the request path; errors are swallowed.
  onBlocked?: (info: {
    route: string;
    ip: string;
    user?: string;
    retryAfterSec: number;
  }) => void;
}

// The per-IP, per-route defaults for the OAuth token endpoint, which
// the OAuth module itself flags as having no rate limiting. Wire it in
// front of the token handler with `api.use()`; it changes nothing about
// OAuth itself, it only refuses the 6th token request per minute from
// one IP. Pass options to tighten or loosen it for a deployment.
export function oauthTokenRateLimit(
  options: Omit<RateLimitOptions, "routes"> = {},
): Middleware {
  return createRateLimit({ limit: 5, windowSec: 60, ...options });
}

// Normalise a path for bucket keys and override lookup: one trailing
// slash removed (except the root), lowercased. Two spellings of one
// route must share one bucket, or an attacker alternates spellings and
// doubles the budget. Lowercasing can only merge buckets, never split
// them, so it fails closed; routes that genuinely differ only by case
// share a budget, which is the safe direction.
export function normalizeRoutePath(pathname: string): string {
  let path = pathname.toLowerCase();
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  return path || "/";
}

// Segments that look like a per-resource identifier rather than a route
// name: pure numbers, UUIDs, long hex, and long mixed alphanumeric ids
// (cuid/nanoid-style). A static segment that happens to match (a route
// literally named by a 24+ char id) merges into the :param bucket of
// its siblings — that fails closed (shared budget), never open.
const PARAM_LIKE_SEGMENT =
  /^(?:\d+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{16,}|(?=[a-z0-9_-]{24,}$)(?=.*\d)(?=.*[a-z])[a-z0-9_-]+)$/;

/**
 * The bucket route for a pathname: normalised, with parameter segments
 * collapsed to `:param`.
 *
 * SECURITY (audit 2026-12-11): buckets used to key on the raw pathname,
 * so `/users/100`, `/users/101`, ... each minted a fresh bucket and a
 * per-route limit on a parameterised route never fired. The middleware
 * has no route-pattern registry to consult, so it collapses (a) any
 * segment equal to a known `ctx.params` value, (b) pattern segments
 * (`:id`, `[id]`, `{id}` — so `routes` override keys can be written as
 * patterns), and (c) identifier-looking segments (see above). Slug
 * params that look like words still need (a) to collapse; when the
 * limiter runs inside the matched route, ctx.params provides it.
 */
export function collapseRouteParams(
  pathname: string,
  paramValues: Iterable<string> = [],
): string {
  let path = normalizeRoutePath(pathname);
  const values = new Set<string>();
  for (const value of paramValues) {
    if (!value) continue;
    const lower = value.toLowerCase();
    values.add(lower);
    // Catch-all params span segments; collapse the whole span first.
    if (lower.includes("/")) {
      path = path.split(`/${lower}/`).join("/:param/");
      if (path.endsWith(`/${lower}`)) {
        path = `${path.slice(0, -lower.length)}:param`;
      }
    }
  }
  const segments = path.split("/").map((segment) => {
    if (!segment) return segment;
    if (
      segment.startsWith(":") ||
      /^\[.*\]$/.test(segment) ||
      /^\{.*\}$/.test(segment) ||
      values.has(segment) ||
      PARAM_LIKE_SEGMENT.test(segment)
    ) {
      return ":param";
    }
    // ctx.params values arrive decoded; the pathname may carry the
    // percent-encoded spelling of the same value.
    if (segment.includes("%")) {
      try {
        if (values.has(decodeURIComponent(segment))) return ":param";
      } catch {
        // Malformed escape: leave the segment as-is.
      }
    }
    return segment;
  });
  return segments.join("/") || "/";
}

// The 429 body never varies: one pre-serialized constant instead of a
// JSON.stringify per refused request.
const RATE_LIMIT_429_BODY = '{"error":"Too many requests"}';

// An IPv4 client seen over an IPv6 socket arrives as "::ffff:1.2.3.4"
// (that is what `server.requestIP` returns for a loopback client, and
// for any IPv4 peer on a dual-stack socket). Without normalising, the
// same client holds two buckets — one per address spelling — and gets
// twice the budget. Only the mapped form is folded; a genuine IPv6
// address is left exactly as it arrived.
function normalizeIp(ip: string): string {
  // The regex only ever matches an address starting with the mapped
  // prefix, so skip it outright for every other address.
  if (!ip.startsWith("::ffff:")) return ip;
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  return mapped ? mapped[1]! : ip;
}

// Resolve the client IP. Mirrors auth's resolution order: peer address
// first, then — only when proxies are trusted — the forwarded headers,
// counting back from the right past the trusted proxies. Returns
// "unknown" when nothing is known, never a loopback address: labelling
// every unidentified client as 127.0.0.1 would put them all in one
// bucket, which is exactly the collapse this middleware must avoid.
export function resolveClientIp(
  req: Request,
  options: Pick<RateLimitOptions, "trustProxy" | "trustedProxyCount" | "getClientIp">,
): string {
  let ip: string | undefined;
  try {
    ip = options.getClientIp?.(req);
  } catch {
    ip = undefined;
  }
  if (!ip) ip = peerAddress(req);

  if (options.trustProxy) {
    const headers = req.headers;
    const cf = headers.get("cf-connecting-ip")?.trim();
    const real = headers.get("x-real-ip")?.trim();
    const fwd = headers.get("x-forwarded-for");
    if (cf) ip = cf;
    else if (real) ip = real;
    else if (fwd) {
      const parts = fwd
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);
      if (parts.length > 0) {
        const trusted = Math.max(0, options.trustedProxyCount ?? 1);
        ip = parts[Math.max(0, parts.length - 1 - trusted)] ?? ip;
      }
    }
  }

  return ip ? normalizeIp(ip) : "unknown";
}

function validateRule(rule: RateLimitRule, where: string): void {
  if (!Number.isFinite(rule.limit) || rule.limit < 1 || !Number.isInteger(rule.limit)) {
    throw new TypeError(
      `rateLimit: ${where} limit must be a finite integer of at least 1, got ${rule.limit}. ` +
        "A non-finite limit disables the limiter instead of failing it.",
    );
  }
  if (!Number.isFinite(rule.windowSec) || rule.windowSec < 1) {
    throw new TypeError(
      `rateLimit: ${where} windowSec must be a finite number of at least 1, got ${rule.windowSec}. ` +
        "A zero window resets the bucket on every request, so the limit never accumulates.",
    );
  }
}

function resolveUserId(ctx: Context, custom?: RateLimitOptions["userId"]): string | undefined {
  if (custom) {
    try {
      const id = custom(ctx);
      return typeof id === "string" && id ? id : undefined;
    } catch {
      return undefined;
    }
  }
  const state = ctx.state as Record<string, unknown>;
  const user = state.user;
  if (typeof user === "string" && user) return user;
  if (user && typeof user === "object") {
    const id = (user as Record<string, unknown>).id;
    if (typeof id === "string" && id) return id;
  }
  const userId = state.userId;
  return typeof userId === "string" && userId ? userId : undefined;
}

/**
 * One rule's penalty levels, computed once at createRateLimit() instead
 * of per request per bucket: the limit/window for every level, plus the
 * TTL padding every store write adds (`windowSec * 2 ** maxLevel + 1`).
 * `level` itself is never read by the middleware (only limit and
 * windowSec are), so it is not stored.
 */
interface CompiledRule {
  levels: Array<{ limit: number; windowSec: number }>;
  ttlPad: number;
}

function compileRule(
  rule: RateLimitRule,
  violationsPerLevel: number,
  maxLevel: number,
): CompiledRule {
  const levels: Array<{ limit: number; windowSec: number }> = [];
  for (let level = 0; level <= maxLevel; level++) {
    levels.push({
      limit: Math.max(1, Math.floor(rule.limit / 2 ** level)),
      windowSec: rule.windowSec * 2 ** level,
    });
  }
  return { levels, ttlPad: rule.windowSec * 2 ** maxLevel + 1 };
}

function withHeaders(response: Response, headers: Record<string, string>): Response {
  // Set in place: the old code copied the headers and re-wrapped the
  // body into a new Response on every response (~2–3µs). Responses
  // built by handlers have mutable headers; the re-wrap survives as the
  // fallback for immutable ones (e.g. a Response from fetch).
  try {
    for (const [name, value] of Object.entries(headers)) {
      response.headers.set(name, value);
    }
    return response;
  } catch {
    const next = new Headers(response.headers);
    for (const [name, value] of Object.entries(headers)) next.set(name, value);
    const nullBody = response.status === 204 || response.status === 304 || response.status === 205;
    return new Response(nullBody ? null : response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: next,
    });
  }
}

export function createRateLimit(options: RateLimitOptions = {}): Middleware {
  const defaultRule: RateLimitRule = {
    limit: options.limit ?? 100,
    windowSec: options.windowSec ?? 60,
  };
  validateRule(defaultRule, "default");
  const overrides = new Map<string, RateLimitRule>();
  for (const [path, rule] of Object.entries(options.routes ?? {})) {
    validateRule(rule, `route "${path}"`);
    // Override keys are patterns: "/users/:id" (or "/users/[id]") names
    // the same bucket route every /users/<id> request collapses to.
    overrides.set(collapseRouteParams(path), rule);
  }
  const maxKeys = options.maxKeys ?? 100_000;
  if (!Number.isFinite(maxKeys) || maxKeys < 1) {
    throw new TypeError(
      `rateLimit: maxKeys must be a finite number of at least 1, got ${String(options.maxKeys)}.`,
    );
  }
  const store = options.store ?? new MemoryRateLimitStore();
  const dimensions = options.dimensions ?? ["ip"];
  for (const dimension of dimensions) {
    if (dimension !== "ip" && dimension !== "user") {
      throw new TypeError(
        `rateLimit: unknown dimension "${dimension}". Only "ip" and "user" exist; ` +
          "an unknown dimension would silently limit nothing.",
      );
    }
  }
  const violationsPerLevel = options.escalation?.violationsPerLevel ?? 3;
  const maxLevel = options.escalation?.maxLevel ?? 2;
  if (!Number.isFinite(violationsPerLevel) || violationsPerLevel < 1) {
    throw new TypeError("rateLimit: escalation.violationsPerLevel must be at least 1.");
  }
  if (!Number.isFinite(maxLevel) || maxLevel < 0) {
    throw new TypeError("rateLimit: escalation.maxLevel must be at least 0.");
  }
  // Everything below is computed once here, not per request: which
  // dimensions apply, every rule's penalty levels, and — behind the
  // bounded route cache — the normalized route, its encoded form, and
  // its compiled rule for each pathname seen. The old code re-ran
  // dimensions.includes(), normalizeRoutePath(), encodeURIComponent()
  // and the penalty arithmetic on every request.
  const hasIp = dimensions.includes("ip");
  const hasUser = dimensions.includes("user");
  const defaultCompiled = compileRule(defaultRule, violationsPerLevel, maxLevel);
  const compiledOverrides = new Map<string, CompiledRule>();
  for (const [path, rule] of overrides) {
    compiledOverrides.set(path, compileRule(rule, violationsPerLevel, maxLevel));
  }
  // Bounded cache: raw pathname -> normalized route + encoded route +
  // compiled rule. Route cardinality is low in practice; the cap keeps
  // a flood of distinct paths from growing it without bound.
  const ROUTE_CACHE_CAP = 4096;
  interface RouteEntry {
    route: string;
    encodedRoute: string;
    compiled: CompiledRule;
  }
  const routeCache = new Map<string, RouteEntry>();
  function routeEntry(pathname: string, paramValues: string[]): RouteEntry {
    // Param values change the collapsed route, so they are part of the
    // cache key; without them the key is just the pathname, as before.
    const cacheKey = paramValues.length
      ? `${pathname}\0${paramValues.join("\0")}`
      : pathname;
    let entry = routeCache.get(cacheKey);
    if (entry) return entry;
    const route = collapseRouteParams(pathname, paramValues);
    const compiled = compiledOverrides.get(route) ?? defaultCompiled;
    entry = { route, encodedRoute: encodeURIComponent(route), compiled };
    if (routeCache.size >= ROUTE_CACHE_CAP) routeCache.clear();
    routeCache.set(cacheKey, entry);
    return entry;
  }
  // Fallback bucket for keys past the cap. One per route and dimension,
  // so a flood of forged keys degrades to sharing a route's budget
  // rather than sharing every route's budget at once.
  const SHARED = "__shared__";

  // Per-bucket promise chains. Judge+increment must be atomic within
  // the process or a concurrent burst on a fresh/rolled-over bucket
  // admits everyone. Keys are acquired in sorted order so two
  // requests with overlapping bucket sets cannot deadlock. The
  // handler itself (next()) runs outside the lock.
  const chains = new Map<string, Promise<void>>();
  async function acquireBuckets(keys: string[]): Promise<() => void> {
    const releases: Array<() => void> = [];
    for (const key of [...new Set(keys)].sort()) {
      const previous = chains.get(key) ?? Promise.resolve();
      let release!: () => void;
      const mine = new Promise<void>((resolve) => (release = resolve));
      const tail = previous.then(() => mine);
      chains.set(key, tail);
      await previous;
      releases.push(() => {
        // Drop our entry unless a waiter already chained behind us,
        // else forged keys grow this map forever past the store cap.
        if (chains.get(key) === tail) chains.delete(key);
        release();
      });
    }
    return () => {
      for (const release of releases.reverse()) release();
    };
  }

  type Bucket = { key: string; dimension: string; value: string };
  type BucketState = {
    key: string;
    record: RateLimitCounter;
    effective: { limit: number; windowSec: number };
  };
  type Outcome =
    | Response
    | { limit: number; remaining: number; resetAt: number };

  function bucketsFor(
    ctx: Context,
  ): { entry: RouteEntry; route: string; ip: string; user?: string; buckets: Bucket[] } {
    const paramValues = ctx.params
      ? Object.values(ctx.params).filter(
          (value): value is string => typeof value === "string" && !!value,
        )
      : [];
    const entry = routeEntry(ctx.url.pathname, paramValues);
    const ip = resolveClientIp(ctx.req, options);
    const user = hasUser ? resolveUserId(ctx, options.userId) : undefined;

    // One bucket per dimension, each keyed by route so routes never
    // share a budget. The key parts are encoded, so a user id or IP
    // containing a separator cannot collide with a different key: two
    // different (route, dimension, value) triples always encode to two
    // different keys.
    const buckets: Bucket[] = [];
    if (hasIp) {
      buckets.push({ key: `rl:${entry.encodedRoute}:ip:${encodeURIComponent(ip)}`, dimension: "ip", value: ip });
    }
    if (user !== undefined) {
      buckets.push({ key: `rl:${entry.encodedRoute}:user:${encodeURIComponent(user)}`, dimension: "user", value: user });
    }
    // No dimension at all (an empty `dimensions` list) still limits
    // per route, so the middleware can never be configured into a
    // no-op by accident.
    if (buckets.length === 0) {
      buckets.push({ key: `rl:${entry.encodedRoute}:route:all`, dimension: "route", value: "all" });
    }
    return { entry, route: entry.route, ip, user, buckets };
  }

  function buildState(
    key: string,
    record: RateLimitCounter | null,
    now: number,
    compiled: CompiledRule,
  ): BucketState {
    if (!record || now > record.resetAt) {
      // A window just ended. If it ended clean — no violation was
      // counted in it — one violation decays, so a key that behaved
      // works its way back to normal treatment.
      const violations = record
        ? record.violationWindow === record.resetAt
          ? record.violations
          : Math.max(0, record.violations - 1)
        : 0;
      // The penalty level is a table lookup into the rule compiled at
      // createRateLimit() — the old code recomputed the halving and
      // doubling (and allocated the object) on every bucket.
      const level = Math.min(maxLevel, Math.floor(violations / violationsPerLevel));
      const effective = compiled.levels[level]!;
      return {
        key,
        record: {
          count: 0,
          resetAt: now + effective.windowSec * 1000,
          violations,
        },
        effective,
      };
    }
    const level = Math.min(
      maxLevel,
      Math.floor(record.violations / violationsPerLevel),
    );
    return { key, record, effective: compiled.levels[level]! };
  }

  /**
   * Judge every bucket before changing any of them: a request refused
   * by one bucket must not consume the buckets that passed. Mutates
   * the records and returns the writes to persist plus the outcome;
   * the caller performs the writes through its store (sync or async).
   */
  function decide(
    ctx: Context,
    route: string,
    ip: string,
    user: string | undefined,
    states: BucketState[],
    now: number,
    compiled: CompiledRule,
  ): {
    outcome: Outcome;
    writes: Array<{ key: string; record: RateLimitCounter; ttlSec: number }>;
    blockedInfo?: { route: string; ip: string; user?: string; retryAfterSec: number };
  } {
    const blocked = states.filter((s) => s.record.count + 1 > s.effective.limit);
    if (blocked.length > 0) {
      let retryAfterSec = 1;
      for (const s of blocked) {
        const retry = Math.ceil((s.record.resetAt - now) / 1000);
        if (retry > retryAfterSec) retryAfterSec = retry;
      }
      const writes = blocked.map((state) => {
        // At most one violation per window: a burst that is already over
        // the limit does not keep escalating the key while it is refused.
        if (state.record.violationWindow !== state.record.resetAt) {
          state.record.violations += 1;
          state.record.violationWindow = state.record.resetAt;
        }
        return {
          key: state.key,
          record: state.record,
          ttlSec: Math.max(
            1,
            Math.ceil((state.record.resetAt - now) / 1000) +
              // Keep the record past its window so the next window can see
              // whether it ended clean and decay a violation.
              compiled.ttlPad,
          ),
        };
      });
      // onBlocked fires from the caller after the writes persist,
      // matching the old order (store first, hook second).
      // The body is deliberately generic: it names no IP, user, route
      // budget or penalty level, so a refused client learns nothing
      // about whose bucket it hit or how close it is to the next level.
      return {
        outcome: new Response(RATE_LIMIT_429_BODY, {
          status: 429,
          headers: {
            "content-type": "application/json; charset=utf-8",
            "retry-after": String(retryAfterSec),
          },
        }),
        writes,
        blockedInfo: { route, ip, user, retryAfterSec },
      };
    }

    const writes = states.map((state) => {
      state.record.count += 1;
      return {
        key: state.key,
        record: state.record,
        ttlSec: Math.max(
          1,
          Math.ceil((state.record.resetAt - now) / 1000) + compiled.ttlPad,
        ),
      };
    });

    // The strictest bucket decides what the client sees, and the
    // handler can read the same numbers from ctx.state.rateLimit.
    let limit = Infinity;
    let remaining = Infinity;
    let resetAt = 0;
    for (const s of states) {
      if (s.effective.limit < limit) limit = s.effective.limit;
      const rem = s.effective.limit - s.record.count;
      if (rem < remaining) remaining = rem;
      if (s.record.resetAt > resetAt) resetAt = s.record.resetAt;
    }
    (ctx.state as Record<string, unknown>).rateLimit = {
      limit,
      remaining,
      resetAt,
      route,
    };
    return { outcome: { limit, remaining, resetAt }, writes };
  }

  function notifyBlocked(
    info?: { route: string; ip: string; user?: string; retryAfterSec: number },
  ): void {
    if (!info) return;
    try {
      options.onBlocked?.(info);
    } catch {
      // A logging hook must never fail the request it reports on.
    }
  }

  function finish(
    outcome: Outcome,
    next: () => Response | Promise<Response>,
  ): Response | Promise<Response> {
    if (outcome instanceof Response) return outcome;
    const { limit, remaining, resetAt } = outcome;
    const headers = {
      "x-ratelimit-limit": String(limit),
      "x-ratelimit-remaining": String(remaining),
      "x-ratelimit-reset": String(Math.ceil(resetAt / 1000)),
    };
    const response = next();
    return response !== null &&
      typeof response === "object" &&
      typeof (response as PromiseLike<Response>).then === "function"
      ? (response as Promise<Response>).then((res) =>
          withHeaders(res, headers),
        )
      : withHeaders(response as Response, headers);
  }

  // Memory store: judge+increment in one synchronous section. That is
  // atomic by construction (no await between read and write), so the
  // per-bucket promise chains are unnecessary — and a sync handler
  // downstream keeps the whole dispatch synchronous.
  if (store instanceof MemoryRateLimitStore) {
    const memory = store;
    return ((ctx: Context, next: () => Response | Promise<Response>) => {
      const { entry, route, ip, user, buckets } = bucketsFor(ctx);
      const compiled = entry.compiled;
      const now = Date.now();
      const states: BucketState[] = [];
      for (const bucket of buckets) {
        let key = bucket.key;
        let record = memory.getSync(key);
        if (!record && memory.size() >= maxKeys) {
          // New key, store full: it shares the fallback bucket instead
          // of minting another one. An existing key keeps its own.
          key = `rl:${entry.encodedRoute}:${bucket.dimension}:${SHARED}`;
          record = memory.getSync(key);
        }
        states.push(buildState(key, record, now, compiled));
      }
      const { outcome, writes, blockedInfo } = decide(ctx, route, ip, user, states, now, compiled);
      for (const write of writes) memory.setSync(write.key, write.record, write.ttlSec);
      notifyBlocked(blockedInfo);
      return finish(outcome, next);
    }) as Middleware;
  }

  return (async (ctx, next) => {
    const { entry, route, ip, user, buckets } = bucketsFor(ctx);
    const compiled = entry.compiled;

    const releaseBuckets = await acquireBuckets(buckets.map((b) => b.key));
    let outcome: Outcome;
    try {
      const now = Date.now();
      const canCap = typeof store.size === "function";
      const states: BucketState[] = [];
      for (const bucket of buckets) {
        let key = bucket.key;
        let record = await store.get(key);
        if (!record && canCap) {
          const size = await store.size!();
          if (size >= maxKeys) {
            key = `rl:${entry.encodedRoute}:${bucket.dimension}:${SHARED}`;
            record = await store.get(key);
          }
        }
        states.push(buildState(key, record, now, compiled));
      }
      const decided = decide(ctx, route, ip, user, states, now, compiled);
      for (const write of decided.writes) {
        await store.set(write.key, write.record, write.ttlSec);
      }
      notifyBlocked(decided.blockedInfo);
      outcome = decided.outcome;
    } finally {
      releaseBuckets();
    }
    return finish(outcome, next as () => Response | Promise<Response>);
  }) as Middleware;
}
