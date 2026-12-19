// Per-IP fixed-window rate limiting for the small built-in handlers
// (DoH, WebFinger) that answer unauthenticated requests.
//
// Why these endpoints need it: /dns-query is an open resolver —
// unmetered, it is free DNS amplification-adjacent infrastructure and
// a way to burn the host's resolver quota. /.well-known/webfinger
// answers account-existence questions, so unmetered it is an
// enumeration oracle with a database lookup per guess.
//
// The client address is the peer address recorded at the edge
// (func/peer.ts), never a forwarded header: a direct client can set
// x-forwarded-for to anything and mint a fresh bucket per request.
// Behind a proxy, pass getClientIp that reads the address your proxy
// guarantees. Requests with no recorded peer (direct handler calls,
// tests) share one "unknown" bucket — still metered, never exempt.

import { peerAddress } from "./peer";

export interface IpRateLimitOptions {
  /** Requests allowed per window per IP. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
  /** Resolve the client address; defaults to the recorded peer address. */
  getClientIp?: (req: Request) => string | undefined;
}

export interface IpRateLimiter {
  /** True when the request may proceed; false when it is over budget. */
  allow(req: Request): boolean;
  /** Seconds until the caller's window resets (for Retry-After). */
  retryAfterSec(req: Request): number;
}

// Cap tracked IPs so a scan from many addresses cannot grow the map
// without bound; expired buckets are pruned first, then oldest.
const MAX_BUCKETS = 10_000;

export function createIpRateLimiter(
  options: IpRateLimitOptions,
): IpRateLimiter {
  if (!Number.isFinite(options.limit) || options.limit < 1) throw new RangeError("ip rate limit: limit must be >= 1");
  if (!Number.isFinite(options.windowMs) || options.windowMs < 1) throw new RangeError("ip rate limit: windowMs must be >= 1");
  const buckets = new Map<string, { count: number; resetAt: number }>();

  function keyFor(req: Request): string {
    return options.getClientIp?.(req) ?? peerAddress(req) ?? "unknown";
  }

  function prune(now: number): void {
    if (buckets.size < MAX_BUCKETS) return;
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
    while (buckets.size >= MAX_BUCKETS) {
      const oldest = buckets.keys().next().value;
      if (oldest === undefined) break;
      buckets.delete(oldest);
    }
  }

  return {
    allow(req: Request): boolean {
      const now = Date.now();
      const key = keyFor(req);
      let bucket = buckets.get(key);
      if (!bucket || bucket.resetAt <= now) {
        prune(now);
        bucket = { count: 0, resetAt: now + options.windowMs };
        buckets.set(key, bucket);
      }
      bucket.count++;
      return bucket.count <= options.limit;
    },
    retryAfterSec(req: Request): number {
      const bucket = buckets.get(keyFor(req));
      if (!bucket) return 1;
      return Math.max(1, Math.ceil((bucket.resetAt - Date.now()) / 1000));
    },
  };
}

/** The 429 both handlers answer, with Retry-After. */
export function rateLimitedResponse(
  limiter: IpRateLimiter,
  req: Request,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response("Too Many Requests", {
    status: 429,
    headers: {
      ...extraHeaders,
      "Retry-After": String(limiter.retryAfterSec(req)),
      "Cache-Control": "no-store",
    },
  });
}
