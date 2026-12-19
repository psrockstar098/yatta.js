/**
 * Idempotency keys: a client that repeats a request with the same
 * `Idempotency-Key` gets the first response back instead of running the
 * handler twice. Concurrent duplicates share the in-flight execution.
 *
 * The shipped store is in-memory (one process). Multi-instance apps
 * implement `IdempotencyStore` on their shared database — the contract
 * is `get`/`set`/`delete` with TTL handled by the middleware timestamps.
 */
import { HttpError, type Context, type Middleware } from "./api";

export interface IdempotencyRecord {
  fingerprint: string;
  status: number;
  headers: Array<[string, string]>;
  body: string;
  storedAt: number;
}

export interface IdempotencyStore {
  get(key: string): Promise<IdempotencyRecord | undefined> | IdempotencyRecord | undefined;
  set(key: string, record: IdempotencyRecord): Promise<void> | void;
  delete(key: string): Promise<void> | void;
}

/** Bounded in-memory store; oldest entries evict past `maxEntries`. */
export class MemoryIdempotencyStore implements IdempotencyStore {
  private records = new Map<string, IdempotencyRecord>();
  constructor(private readonly maxEntries = 10_000) {}
  get(key: string) {
    return this.records.get(key);
  }
  set(key: string, record: IdempotencyRecord) {
    this.records.delete(key);
    this.records.set(key, record);
    while (this.records.size > this.maxEntries) {
      const oldest = this.records.keys().next().value;
      if (oldest === undefined) break;
      this.records.delete(oldest);
    }
  }
  delete(key: string) {
    this.records.delete(key);
  }
}

export interface IdempotencyOptions {
  store?: IdempotencyStore;
  /** How long a stored response replays. Default 24h. */
  ttlMs?: number;
  /** Header carrying the key. Default `idempotency-key`. */
  header?: string;
  /** Require the header on unsafe methods (400 when absent). Default false. */
  required?: boolean;
  /**
   * Distinguishes payloads under one key; a mismatch is a 422, because
   * reusing a key for a different operation is a client bug. Default
   * fingerprints method + path only — pass one that hashes the body
   * when the body matters (reading it here would consume the stream).
   */
  fingerprint?: (ctx: Context) => string | Promise<string>;
  now?: () => number;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS", "QUERY"]);

/**
 * Middleware factory:
 *
 *   api.use(idempotency());
 *   api.post("/orders", handler); // safe to retry with Idempotency-Key
 *
 * Only responses below 500 are stored: a server error must stay
 * retryable for real. Replays carry `Idempotency-Replayed: true`.
 */
export function idempotency(options: IdempotencyOptions = {}): Middleware {
  const store = options.store ?? new MemoryIdempotencyStore();
  const ttlMs = options.ttlMs ?? 24 * 60 * 60 * 1000;
  const header = (options.header ?? "idempotency-key").toLowerCase();
  const now = options.now ?? Date.now;
  const inFlight = new Map<string, Promise<Response>>();

  return async (ctx, next) => {
    const method = ctx.req.method.toUpperCase();
    if (SAFE_METHODS.has(method)) return next();
    const key = ctx.req.headers.get(header);
    if (!key) {
      if (options.required) {
        throw new HttpError(400, `Missing ${header} header`, {
          errorCode: "IDEMPOTENCY_KEY_REQUIRED",
        });
      }
      return next();
    }
    if (key.length > 255) {
      throw new HttpError(400, "Idempotency-Key is too long", {
        errorCode: "IDEMPOTENCY_KEY_INVALID",
      });
    }
    const scope = `${method} ${ctx.url.pathname} ${key}`;
    const fingerprint =
      (await options.fingerprint?.(ctx)) ?? `${method} ${ctx.url.pathname}`;

    const existing = await store.get(scope);
    if (existing) {
      if (now() - existing.storedAt > ttlMs) {
        await store.delete(scope);
      } else {
        if (existing.fingerprint !== fingerprint) {
          throw new HttpError(
            422,
            "Idempotency-Key was already used for a different request",
            { errorCode: "IDEMPOTENCY_KEY_REUSED" },
          );
        }
        const headers = new Headers(existing.headers);
        headers.set("idempotency-replayed", "true");
        return new Response(existing.body, { status: existing.status, headers });
      }
    }

    const pending = inFlight.get(scope);
    if (pending) {
      const shared = await pending;
      const headers = new Headers(shared.headers);
      headers.set("idempotency-replayed", "true");
      return new Response(await shared.clone().text(), {
        status: shared.status,
        headers,
      });
    }

    const execution = (async () => {
      const response = await next();
      if (response.status < 500) {
        await store.set(scope, {
          fingerprint,
          status: response.status,
          headers: [...response.headers.entries()],
          body: await response.clone().text(),
          storedAt: now(),
        });
      }
      return response;
    })();
    inFlight.set(scope, execution);
    try {
      return await execution;
    } finally {
      inFlight.delete(scope);
    }
  };
}
