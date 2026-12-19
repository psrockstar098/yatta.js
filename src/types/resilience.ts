/**
 * Resilience policies for calls to things that can be slow or down:
 * timeout, retry with backoff, circuit breaker, bulkhead, fallback.
 *
 * State is per-process on purpose (breakers/bulkheads multiply with
 * instances — that is the honest limit, same as Nest's resilience
 * package). Retry only what is safe to repeat: pass `retryable` or
 * mark the call idempotent; a blind retry of a payment is a bug.
 */

export class TimeoutError extends Error {
  constructor(ms: number) {
    super(`Timed out after ${ms}ms`);
    this.name = "TimeoutError";
  }
}

export class CircuitOpenError extends Error {
  readonly retryAfterMs: number;
  constructor(retryAfterMs: number) {
    super(`Circuit is open; retry after ${retryAfterMs}ms`);
    this.name = "CircuitOpenError";
    this.retryAfterMs = retryAfterMs;
  }
}

export class BulkheadFullError extends Error {
  constructor(limit: number) {
    super(`Bulkhead full: ${limit} calls already in flight`);
    this.name = "BulkheadFullError";
  }
}

/** Reject if `fn` does not settle within `ms`. The work itself is not cancelled unless it honours the signal. */
export async function withTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T> | T,
  ms: number,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve().then(() => fn(controller.signal)),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new TimeoutError(ms));
        }, ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export interface RetryOptions {
  /** Total attempts including the first. Default 3. */
  attempts?: number;
  /** First delay; doubles each attempt. Default 100ms. */
  baseDelayMs?: number;
  maxDelayMs?: number;
  /** Full jitter on the delay. Default true. */
  jitter?: boolean;
  /** Return false to stop retrying this error. Default: retry everything except CircuitOpen/BulkheadFull. */
  retryable?: (error: unknown, attempt: number) => boolean;
  onRetry?: (error: unknown, attempt: number, delayMs: number) => void;
  sleep?: (ms: number) => Promise<void>;
}

export async function retry<T>(
  fn: (attempt: number) => Promise<T> | T,
  options: RetryOptions = {},
): Promise<T> {
  const attempts = Math.max(1, options.attempts ?? 3);
  const base = options.baseDelayMs ?? 100;
  const max = options.maxDelayMs ?? 10_000;
  const sleep = options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;
      if (attempt === attempts) break;
      const retryable =
        options.retryable?.(err, attempt) ??
        !(err instanceof CircuitOpenError || err instanceof BulkheadFullError);
      if (!retryable) break;
      const capped = Math.min(max, base * 2 ** (attempt - 1));
      const delay = options.jitter === false ? capped : Math.random() * capped;
      options.onRetry?.(err, attempt, delay);
      await sleep(delay);
    }
  }
  throw lastError;
}

export interface CircuitBreakerOptions {
  /** Consecutive failures that open the circuit. Default 5. */
  failureThreshold?: number;
  /** How long the circuit stays open before a trial call. Default 30s. */
  resetMs?: number;
  now?: () => number;
}

/**
 * Closed → (threshold failures) → open → (resetMs) → half-open trial →
 * success closes, failure re-opens. One trial at a time in half-open.
 */
export class CircuitBreaker {
  private failures = 0;
  private openedAt: number | null = null;
  private trialInFlight = false;
  private readonly threshold: number;
  private readonly resetMs: number;
  private readonly now: () => number;

  constructor(options: CircuitBreakerOptions = {}) {
    this.threshold = Math.max(1, options.failureThreshold ?? 5);
    this.resetMs = options.resetMs ?? 30_000;
    this.now = options.now ?? Date.now;
  }

  get state(): "closed" | "open" | "half-open" {
    if (this.openedAt === null) return "closed";
    return this.now() - this.openedAt >= this.resetMs ? "half-open" : "open";
  }

  async run<T>(fn: () => Promise<T> | T): Promise<T> {
    if (this.openedAt !== null) {
      const elapsed = this.now() - this.openedAt;
      if (elapsed < this.resetMs || this.trialInFlight) {
        throw new CircuitOpenError(Math.max(0, this.resetMs - elapsed));
      }
      this.trialInFlight = true;
      try {
        const result = await fn();
        this.openedAt = null;
        this.failures = 0;
        return result;
      } catch (err) {
        this.openedAt = this.now();
        throw err;
      } finally {
        this.trialInFlight = false;
      }
    }
    try {
      const result = await fn();
      this.failures = 0;
      return result;
    } catch (err) {
      if (++this.failures >= this.threshold) this.openedAt = this.now();
      throw err;
    }
  }
}

/** Cap concurrent calls; excess calls queue up to `maxQueue`, then reject. */
export class Bulkhead {
  private inFlight = 0;
  private waiters: Array<() => void> = [];
  constructor(
    private readonly limit: number,
    private readonly maxQueue = 0,
  ) {
    if (limit < 1) throw new Error("Bulkhead limit must be at least 1");
  }

  async run<T>(fn: () => Promise<T> | T): Promise<T> {
    if (this.inFlight >= this.limit) {
      if (this.waiters.length >= this.maxQueue) {
        throw new BulkheadFullError(this.limit);
      }
      await new Promise<void>((resolve) => this.waiters.push(resolve));
    } else {
      this.inFlight++;
    }
    try {
      return await fn();
    } finally {
      const next = this.waiters.shift();
      if (next) next(); // hand the slot over; inFlight stays the same
      else this.inFlight--;
    }
  }
}

export interface ResiliencePolicy {
  timeoutMs?: number;
  retry?: RetryOptions;
  breaker?: CircuitBreaker;
  bulkhead?: Bulkhead;
  fallback?: (error: unknown) => unknown;
}

/**
 * Compose policies around one call: bulkhead → breaker → retry → timeout.
 * Retry sits inside the breaker so one logical call counts once.
 */
export async function resilient<T>(
  fn: (signal: AbortSignal) => Promise<T> | T,
  policy: ResiliencePolicy = {},
): Promise<T> {
  const attempt = () =>
    policy.timeoutMs ? withTimeout(fn, policy.timeoutMs) : fn(new AbortController().signal);
  const withRetry = () => (policy.retry ? retry(attempt, policy.retry) : attempt());
  const withBreaker = () => (policy.breaker ? policy.breaker.run(withRetry) : withRetry());
  try {
    return await (policy.bulkhead ? policy.bulkhead.run(withBreaker) : withBreaker());
  } catch (err) {
    if (policy.fallback) return policy.fallback(err) as T;
    throw err;
  }
}
