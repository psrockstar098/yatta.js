/**
 * A small fetch-based HTTP client: base URL, timeouts, retries that
 * only repeat safe/idempotent requests by default, interceptors and
 * typed errors. No dependency beyond the runtime's fetch.
 */
import { retry, withTimeout, type RetryOptions } from "./resilience";

export class HttpClientError extends Error {
  readonly status: number;
  readonly body: string;
  constructor(status: number, body: string, url: string) {
    super(`HTTP ${status} from ${url}`);
    this.name = "HttpClientError";
    this.status = status;
    this.body = body;
  }
}

export interface HttpClientOptions {
  baseUrl?: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  retry?: RetryOptions;
  fetch?: typeof fetch;
  /** Runs before each attempt; mutate/return the init. */
  onRequest?: (url: string, init: RequestInit) => RequestInit | Promise<RequestInit>;
  /** Runs on every response before status handling. */
  onResponse?: (response: Response, url: string) => void | Promise<void>;
}

export interface HttpRequestOptions {
  headers?: Record<string, string>;
  /** JSON-serialized when not a string/FormData/URLSearchParams. */
  body?: unknown;
  timeoutMs?: number;
  /** Force/forbid retries for this call (default: safe methods + QUERY). */
  retry?: boolean;
  signal?: AbortSignal;
}

const RETRYABLE_METHODS = new Set(["GET", "HEAD", "OPTIONS", "QUERY", "PUT", "DELETE"]);

export function createHttpClient(options: HttpClientOptions = {}) {
  const doFetch = options.fetch ?? fetch;

  async function request<T = unknown>(
    method: string,
    path: string,
    requestOptions: HttpRequestOptions = {},
  ): Promise<T> {
    const url = options.baseUrl ? new URL(path, options.baseUrl).toString() : path;
    const upper = method.toUpperCase();
    const shouldRetry =
      requestOptions.retry ?? RETRYABLE_METHODS.has(upper);

    const attempt = async (): Promise<T> => {
      let init: RequestInit = {
        method: upper,
        headers: { ...options.headers, ...requestOptions.headers },
        signal: requestOptions.signal,
      };
      if (requestOptions.body !== undefined) {
        if (
          typeof requestOptions.body === "string" ||
          requestOptions.body instanceof FormData ||
          requestOptions.body instanceof URLSearchParams
        ) {
          init.body = requestOptions.body as BodyInit;
        } else {
          init.body = JSON.stringify(requestOptions.body);
          (init.headers as Record<string, string>)["content-type"] ??=
            "application/json";
        }
      }
      if (options.onRequest) init = await options.onRequest(url, init);
      const response = await withTimeout(
        (signal) =>
          doFetch(url, {
            ...init,
            signal: requestOptions.signal
              ? AbortSignal.any([signal, requestOptions.signal])
              : signal,
          }),
        requestOptions.timeoutMs ?? options.timeoutMs ?? 30_000,
      );
      await options.onResponse?.(response, url);
      const text = await response.text();
      if (!response.ok) {
        // 5xx is transient enough to retry; 4xx is an answer.
        const error = new HttpClientError(response.status, text, url);
        if (response.status < 500) {
          (error as { nonRetryable?: boolean }).nonRetryable = true;
        }
        throw error;
      }
      if (!text) return undefined as T;
      const contentType = response.headers.get("content-type") ?? "";
      return (contentType.includes("json") ? JSON.parse(text) : text) as T;
    };

    if (!shouldRetry) return attempt();
    return retry(attempt, {
      attempts: 3,
      baseDelayMs: 100,
      ...options.retry,
      retryable: (err, n) =>
        !(err as { nonRetryable?: boolean })?.nonRetryable &&
        (options.retry?.retryable?.(err, n) ?? true),
    });
  }

  return {
    request,
    get: <T = unknown>(path: string, o?: HttpRequestOptions) => request<T>("GET", path, o),
    post: <T = unknown>(path: string, body?: unknown, o?: HttpRequestOptions) =>
      request<T>("POST", path, { ...o, body }),
    put: <T = unknown>(path: string, body?: unknown, o?: HttpRequestOptions) =>
      request<T>("PUT", path, { ...o, body }),
    patch: <T = unknown>(path: string, body?: unknown, o?: HttpRequestOptions) =>
      request<T>("PATCH", path, { ...o, body }),
    delete: <T = unknown>(path: string, o?: HttpRequestOptions) =>
      request<T>("DELETE", path, o),
    query: <T = unknown>(path: string, body?: unknown, o?: HttpRequestOptions) =>
      request<T>("QUERY", path, { ...o, body }),
  };
}

export type HttpClient = ReturnType<typeof createHttpClient>;
