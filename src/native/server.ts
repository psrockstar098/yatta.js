/**
 * Yatta native server — Zig HTTP/HTTPS in front, your handlers unchanged.
 *
 * `nativeServe` mirrors the `Bun.serve` shape Yatta uses:
 * `{ port, hostname, fetch(req, server), websocket, tls, idleTimeout,
 * maxRequestBodySize }` and returns `{ port, hostname, stop(),
 * requestIP(req), upgrade(req, { data }), publish(topic, data) }`.
 *
 * Zig worker threads accept, parse HTTP/1.1 (keep-alive, chunked,
 * pipelining), terminate TLS 1.3 (X25519, AES-128-GCM /
 * ChaCha20-Poly1305, Ed25519 / ECDSA-P256 certs) and speak
 * WebSocket frames. Requests are batched to JS over Bun FFI; your
 * `fetch` handler runs exactly as before and responses batch back.
 *
 * Fallback always works: no native binary, `YATTA_NATIVE=off`, an RSA
 * TLS key (Zig lane does not sign RSA yet), or any start failure in
 * `auto` mode → plain `Bun.serve`, same handler, logged reason.
 * `server.native` says which lane is live — no silent magic.
 */

import { createHash } from "node:crypto";
import { resolve as resolvePath } from "node:path";
import { existsSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { zigServerSymbols } from "./index";

export type FastRouteFieldType =
  | "string"
  | "number"
  | "integer"
  | "boolean"
  | "uuid";

export interface FastRouteFieldRule {
  /** Default "string". number/integer/boolean/uuid parse strictly;
   *  boolean accepts true/false/1/0 (case-insensitive). */
  type?: FastRouteFieldType;
  /** Missing field → 400. Present-but-empty still type-checks. */
  required?: boolean;
  /** Numeric bound for number/integer; length bound for string. */
  min?: number;
  max?: number;
  /** Allowed values (compared as strings). */
  enum?: string[];
}

export interface FastRouteValidate {
  params?: Record<string, FastRouteFieldRule>;
  query?: Record<string, FastRouteFieldRule>;
  headers?: Record<string, FastRouteFieldRule>;
  /** Fields of a JSON object request body. */
  body?: Record<string, FastRouteFieldRule>;
}

export interface FastRouteRateLimit {
  /** Token bucket size (burst). Must be finite and >= 1. */
  capacity: number;
  /** Tokens refilled per second. Must be finite and >= 0
   *  (0 = fixed quota, never refills). */
  refillPerSec: number;
  /** Bucket identity: "ip" (default, peer address) or a header
   *  name (case-insensitive, e.g. "x-api-key"); a missing/empty
   *  header shares one "global" bucket for the route. */
  key?: "ip" | (string & {});
}

export interface FastRouteResponse {
  status?: number;
  headers?: Record<string, string>;
  body?: string | Uint8Array;
  json?: unknown;
  /** Reflect the request body back entirely in Zig (echo/webhook
   *  endpoints): zero JS per hit, like a static fast route. */
  echo?: boolean;
  /**
   * Template rendered entirely in Zig per hit — handler execution
   * without JS. Key may be a pattern: "GET /users/:id" or
   * "GET /files/*". Placeholders: {{params.id}} {{query.q}}
   * {{headers.x-name}} {{body}} {{method}} {{path}}; prefix
   * {{json:params.id}} for JSON-string escaping. Typed prefixes
   * {{number:params.id}} {{integer:query.n}} {{boolean:query.ok}}
   * {{uuid:headers.x}} {{string:query.s}} (also {{number:body.x}})
   * render the canonical value or null; json: composes, e.g.
   * {{json:number:params.id}}. Content-Type defaults to
   * application/json when the template starts with {.
   */
  template?: string;
  /**
   * Response cache: first hit runs your JS `fetch` handler, the
   * 200 response is stored in Zig and served from there (zero JS)
   * until ttlMs expires. Key = method + full target (incl. query)
   * + varyHeaders values. Set-Cookie/streaming never cached.
   * Opt-in only — use for cacheable dynamic routes.
   */
  cache?: { ttlMs: number; varyHeaders?: string[] };
  /**
   * Request validation checked before the route is served (in
   * Zig on the native lane, in JS on the Bun fallback): a bad
   * request gets `400 {"error":"validation failed","issues":
   * [{"source","name","message"}, ...]}` and never reaches the
   * template/cache/static body or your handler. `body` rules
   * read fields of a JSON object body.
   */
  validate?: FastRouteValidate;
  /**
   * Token-bucket rate limit checked before validation and
   * before the route is served (in Zig on the native lane, in
   * JS on the Bun fallback): over the limit gets
   * `429 {"error":"rate_limited"}` and never reaches the
   * template/cache/static body or your handler. One bucket per
   * route pattern + identity (peer IP by default, or the `key`
   * header value). Bad capacity/refillPerSec/key throws at
   * startup.
   */
  rateLimit?: FastRouteRateLimit;
  /**
   * JSON response shape with placeholder strings, compiled to a
   * template internally (wins over `template`):
   * `{ id: "{{params.id:number}}", q: "{{query.q}}",
   *    ua: "{{headers.user-agent}}", raw: "{{body}}" }`.
   * `:number`/`:integer`/`:boolean` render unquoted (canonical
   * value, or `null` when missing/invalid); plain placeholders
   * render as JSON-escaped strings; `{{body}}` (or `:json`)
   * embeds the raw request body. Placeholders inside longer
   * strings interpolate as escaped string content. Content-Type
   * defaults to application/json.
   */
  jsonShape?: unknown;
}

export interface NativeServeOptions {
  /**
   * Hot routes served entirely in Zig — no FFI crossing, no JS
   * Request/Response per hit. Key is "GET /path", or a pattern
   * "GET /users/:id" / "GET /files/*" for template/cache routes.
   * Static/echo/template hits never touch JS; cache hits serve a
   * stored JS-handler response until TTL. Everything else goes
   * to `fetch`. On the Bun.serve fallback the same table is
   * checked in JS first (template rendered / cache held in JS).
   */
  fastRoutes?: Record<string, FastRouteResponse>;
  /**
   * Auto-promote hot exact routes to Zig fast routes (zero JS
   * per hit until TTL expiry, then the handler runs again).
   *
   * Default ("safe"): only responses the handler explicitly
   * declared cacheable — `Cache-Control: public` and/or a
   * positive `max-age`/`s-maxage`, no Vary/Set-Cookie/private/
   * no-store/no-cache — promote after 3 identical GET 200s,
   * for at most min(max-age, 60s). Identical-but-undeclared
   * responses never promote by default: they can still depend
   * on tenant/IP/custom headers, logging, or time.
   *
   * `true` or an options object is the aggressive opt-in:
   * any identical public GET 200 (no query, no auth/cookie
   * request headers, no Set-Cookie/private/no-store response)
   * promotes for `ttlMs` (default 60s). `false` disables.
   * Bodies over 64KiB, streaming, credentialed, and
   * pattern-shaped paths are never promoted. Native lane
   * only (no-op on Bun fallback and with handlerWorkers).
   */
  autoFastRoutes?: boolean | "safe" | { after?: number; ttlMs?: number; maxRoutes?: number };
  port?: number;
  hostname?: string;
  fetch: (req: Request, server: NativeServer) => Response | Promise<Response> | undefined;
  websocket?: {
    open?: (ws: NativeWebSocket) => void;
    message?: (ws: NativeWebSocket, message: string | Buffer) => void;
    close?: (ws: NativeWebSocket, code: number, reason: string) => void;
    drain?: (ws: NativeWebSocket) => void;
    ping?: (ws: NativeWebSocket, data: Buffer) => void;
    pong?: (ws: NativeWebSocket, data: Buffer) => void;
  };
  tls?: { cert: string; key: string };
  idleTimeout?: number; // seconds, like Bun.serve
  maxRequestBodySize?: number;
  /** Zig worker threads (one in-flight request each).
   *  Default: auto, clamp(availableParallelism, 2, 32). */
  workers?: number;
  /** Share the port via SO_REUSEPORT (cluster workers). Default off:
   *  a second process on the same port fails with EADDRINUSE. */
  reusePort?: boolean;
  development?: boolean;
  error?: (err: Error) => Response;
  /** "auto" (default) falls back to Bun.serve; "required" throws. */
  native?: "auto" | "required" | "off";
  /**
   * Parallel JS handler threads sharing the Zig server queue.
   * Requires `handlerModule` (a module exporting `fetch`); the
   * inline `fetch` above is then used only on the Bun fallback.
   * WebSocket handlers are unsupported in this mode (socket events
   * cannot route to the opening worker). Default 0 = main thread.
   */
  handlerWorkers?: number;
  handlerModule?: string;
  /**
   * Single-thread loop (default on, Linux plain HTTP): the JS
   * thread drives the Zig epoll loop itself, Bun-style, instead
   * of a separate loop thread. Set false for loop threads.
   * Incompatible with handlerWorkers (forced off there).
   */
  singleThread?: boolean;
  /**
   * Pointer dispatch (prototype, opt-in): Zig writes fixed-size
   * descriptors pointing at request slices instead of copying
   * payloads into a serialized poll buffer; JS views slices in
   * place via Bun FFI. Same handlers/API. Ignored with
   * handlerWorkers (multiple pollers would race the WS hold list).
   * Also enabled by YATTA_NATIVE_POINTER_DISPATCH=1.
   */
  pointerDispatch?: boolean;
  /** Internal: handler-worker lane facts that cannot cross the
   *  Worker boundary as functions/secrets (TLS key, route table).
   *  rawOk/url/upgrade must still match the parent server. */
  _workerLane?: {
    tls: boolean;
    hasCacheRoutes: boolean;
    onLoopExit?: () => void;
  };
}

export interface NativeWebSocket {
  data: any;
  readonly readyState: number;
  readonly remoteAddress: string;
  send(data: string | ArrayBufferView | ArrayBuffer): number;
  sendText(data: string): number;
  sendBinary(data: ArrayBufferView | ArrayBuffer): number;
  publish(topic: string, data: string | ArrayBufferView | ArrayBuffer): number;
  subscribe(topic: string): void;
  unsubscribe(topic: string): void;
  isSubscribed(topic: string): boolean;
  close(code?: number, reason?: string): void;
  ping(data?: string | Buffer): void;
  pong(data?: string | Buffer): void;
}

export interface NativeServer {
  readonly port: number;
  readonly hostname: string;
  readonly url: URL;
  /** True when the Zig server is live, false on Bun.serve fallback. */
  readonly native: boolean;
  readonly fallbackReason: string | null;
  /** Resolves when handler workers are live (immediately otherwise);
   *  rejects if a worker fails to start or times out. */
  readonly ready: Promise<void>;
  stop(force?: boolean): Promise<void>;
  requestIP(req: Request): { address: string; port: number; family: string } | null;
  upgrade(req: Request, options?: { data?: any; headers?: Record<string, string> }): boolean;
  publish(topic: string, data: string | ArrayBufferView | ArrayBuffer): number;
  subscriberCount(topic: string): number;
  stats(): string | null;
}

/** Per-request autoFastRoutes observation context: created in
 *  handleHttp only for promotable-shaped requests (exact GET,
 *  no query, no credential headers) and threaded through the
 *  response choke points; null everywhere else. */
interface AutoObserveCtx {
  key: string; // "GET /path"
}

/** Raw response head split around the content-length digits,
 *  pre-encoded: preBytes + digits + postBytes is the full head. */
interface RawHeadParts {
  pre: string;
  post: string;
  preBytes: Uint8Array;
  postBytes: Uint8Array;
}

const encoder = new TextEncoder();
function internMethod(buf: Uint8Array, off: number, len: number): string {
  if (len === 3 && buf[off] === 71 && buf[off + 1] === 69 && buf[off + 2] === 84) return "GET";
  if (len === 4 && buf[off] === 80 && buf[off + 1] === 79 && buf[off + 2] === 83 && buf[off + 3] === 84) return "POST";
  if (len === 3 && buf[off] === 80 && buf[off + 1] === 85 && buf[off + 2] === 84) return "PUT";
  if (len === 4 && buf[off] === 72 && buf[off + 1] === 69 && buf[off + 2] === 65 && buf[off + 3] === 68) return "HEAD";
  return decoder.decode(buf.subarray(off, off + len));
}
const decoder = new TextDecoder();
function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const EMPTY_BODY = new Uint8Array(0);

/** Response heads carrying a cookie are never retained in any
 *  head/response cache: a session value must not sit in a
 *  last-seen slot or be replayable from a cache entry. */
function hasSetCookieHead(head: string): boolean {
  return head.toLowerCase().includes("set-cookie:");
}

/** Cache-Control directives as exact tokens (name -> value, ""
 *  for valueless): "x-public" is not public, "publicx" is not
 *  public, and a quoted/embedded "max-age=0" inside another
 *  directive's value is not a freshness lifetime. Duplicate
 *  max-age/s-maxage keep the smallest (most conservative). */
function parseCacheControl(value: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of value.split(",")) {
    const eq = part.indexOf("=");
    const name = (eq < 0 ? part : part.slice(0, eq)).trim().toLowerCase();
    if (!name) continue;
    let v = eq < 0 ? "" : part.slice(eq + 1).trim();
    if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
    const prev = out.get(name);
    if (prev === undefined) out.set(name, v);
    else if (
      (name === "max-age" || name === "s-maxage") &&
      /^\d+$/.test(prev) && /^\d+$/.test(v) && Number(v) < Number(prev)
    )
      out.set(name, v);
  }
  return out;
}

/** All Cache-Control header lines of a response head, joined. */
function cacheControlFromHead(head: string): string {
  const values: string[] = [];
  for (const line of head.split("\r\n")) {
    const colon = line.indexOf(":");
    if (colon > 0 && line.slice(0, colon).trim().toLowerCase() === "cache-control")
      values.push(line.slice(colon + 1).trim());
  }
  return values.join(",");
}

/** Host header token safe to splice into req.url: no userinfo
 *  (@), space/control, or URL delimiters that would change the
 *  authority the handler sees, and a numeric in-range port. */
function isValidHostToken(host: string): boolean {
  if (!host || host.length > 255) return false;
  for (let i = 0; i < host.length; i++) {
    const c = host.charCodeAt(i);
    if (c <= 0x20 || c === 0x7f || c === 0x40 || c === 0x2f || c === 0x3f || c === 0x23 || c === 0x5c)
      return false;
  }
  let portPart: string | null = null;
  if (host.startsWith("[")) {
    const end = host.indexOf("]");
    if (end <= 1) return false;
    const rest = host.slice(end + 1);
    if (rest) {
      if (!rest.startsWith(":")) return false;
      portPart = rest.slice(1);
    }
  } else {
    const colon = host.lastIndexOf(":");
    if (colon >= 0) {
      if (colon === 0 || host.indexOf(":") !== colon) return false;
      portPart = host.slice(colon + 1);
    }
  }
  if (portPart !== null && (!/^\d+$/.test(portPart) || Number(portPart) > 65535))
    return false;
  return true;
}

/**
 * Light Request: `new Request(url, {headers, body})` parses the URL
 * and copies headers/body in native code per request (~0.7us) even
 * when the handler only reads req.url. This prototype-chained twin
 * (instanceof Request holds) carries url/method as plain fields,
 * materializes a private Headers copy only on first access (the
 * cached parse is shared across keep-alive requests and must never
 * be mutated by a handler), and serves body reads from the already
 * buffered bytes. clone() returns a real Request for forwarding
 * (fetch(req) needs internal slots a light request does not have).
 */
function LightRequest(
  this: any,
  url: string,
  method: string,
  headersCached: Headers,
  body: Uint8Array,
  peer: string,
): void {
  // Only fields every handler path needs; _headers/_signal/
  // bodyUsed materialize on first access (prototype defaults),
  // so the common url/method-only handler pays 5 stores.
  this.url = url;
  this.method = method;
  this._headersCached = headersCached;
  this._body = body;
  this.__yattaPeer = peer;
}
/** Claim the body for one read: false when already used or the
 *  .body stream is locked. An accessed-but-unread stream is
 *  cancelled so it cannot replay bytes after text()/json(). */
function claimBody(req: any): boolean {
  if (req.bodyUsed) return false;
  const stream = req._bodyStream as ReadableStream | undefined;
  if (stream?.locked) {
    req.bodyUsed = true;
    return false;
  }
  req.bodyUsed = true;
  if (stream) void stream.cancel().catch(() => {});
  return true;
}
function bodyAlreadyUsed(): Promise<never> {
  return Promise.reject(new TypeError("Body already used"));
}
LightRequest.prototype = Object.create(Request.prototype);
Object.defineProperties(LightRequest.prototype, {
  url: { value: "", writable: true },
  method: { value: "GET", writable: true },
  bodyUsed: { value: false, writable: true },
  headers: {
    get(this: any) {
      return (this._headers ??= new Headers(this._headersCached));
    },
  },
  body: {
    get(this: any) {
      // Accessing .body does not consume it (Fetch spec): the
      // same stream is returned every time, bodyUsed flips when
      // a reader is taken, the stream is pulled/cancelled, or a
      // body method claims it. GET/HEAD with no bytes: null.
      if (this._bodyStream) return this._bodyStream;
      if (this._body.length === 0 && (this.method === "GET" || this.method === "HEAD"))
        return null;
      const req = this;
      // Copy: the backing slice is poll-buffer/conn-rbuf memory
      // the next dispatch overwrites. Already-claimed bodies get
      // an empty (done) stream, never a second read of the bytes.
      const copy = this.bodyUsed ? EMPTY_BODY : this._body.slice();
      let sent = false;
      const stream = new ReadableStream(
        {
          pull(controller) {
            if (sent) return;
            sent = true;
            req.bodyUsed = true;
            if (copy.length > 0) controller.enqueue(copy);
            controller.close();
          },
          cancel() {
            req.bodyUsed = true;
          },
        },
        { highWaterMark: 0 },
      );
      const origGetReader = stream.getReader.bind(stream);
      (stream as any).getReader = (...args: any[]) => {
        req.bodyUsed = true;
        return (origGetReader as any)(...args);
      };
      this._bodyStream = stream;
      return stream;
    },
  },
  signal: {
    get(this: any) {
      return (this._signal ??= new AbortController().signal);
    },
  },
  redirect: { value: "follow" },
  referrer: { value: "" },
  referrerPolicy: { value: "" },
  mode: { value: "cors" },
  credentials: { value: "same-origin" },
  cache: { value: "default" },
  integrity: { value: "" },
  keepalive: { value: false },
  destination: { value: "" },
  text: {
    value(this: any): Promise<string> {
      if (!claimBody(this)) return bodyAlreadyUsed();
      return Promise.resolve(decoder.decode(this._body));
    },
  },
  json: {
    value(this: any): Promise<any> {
      if (!claimBody(this)) return bodyAlreadyUsed();
      try {
        return Promise.resolve(JSON.parse(decoder.decode(this._body)));
      } catch (err) {
        return Promise.reject(err);
      }
    },
  },
  arrayBuffer: {
    value(this: any): Promise<ArrayBuffer> {
      if (!claimBody(this)) return bodyAlreadyUsed();
      const copy = this._body.slice();
      return Promise.resolve(copy.buffer as ArrayBuffer);
    },
  },
  bytes: {
    value(this: any): Promise<Uint8Array> {
      if (!claimBody(this)) return bodyAlreadyUsed();
      return Promise.resolve(this._body.slice());
    },
  },
  blob: {
    value(this: any): Promise<Blob> {
      if (!claimBody(this)) return bodyAlreadyUsed();
      return Promise.resolve(new Blob([this._body.slice() as BlobPart]));
    },
  },
  formData: {
    value(this: any): Promise<FormData> {
      if (!claimBody(this)) return bodyAlreadyUsed();
      try {
        return new Response(this._body.slice() as BodyInit, {
          headers: this.headers,
        }).formData();
      } catch (err) {
        return Promise.reject(err);
      }
    },
  },
  clone: {
    value(this: any): Request {
      if (this.bodyUsed || this._bodyStream?.locked)
        throw new TypeError("Body is disturbed or locked");
      return new Request(this.url, {
        method: this.method,
        headers: this.headers,
        body:
          this.method === "GET" || this.method === "HEAD" || this._body.length === 0
            ? undefined
            : (this._body.slice() as BodyInit),
      });
    },
  },
});

interface PendingUpgrade {
  id: bigint;
  data: any;
  headers?: Record<string, string>;
  key: string;
  peer: string;
}

// Error logging is rate-limited: first error per second logs in
// full, the rest are counted and summarized. A failing handler
// under load must not turn into a console-write flood.
let lastErrLogMs = 0;
let suppressedErrs = 0;
function logError(tag: string, err: unknown): void {
  const now = Date.now();
  if (now - lastErrLogMs >= 1000) {
    if (suppressedErrs > 0) console.error(`[native-server] ${suppressedErrs} more errors suppressed`);
    suppressedErrs = 0;
    lastErrLogMs = now;
    console.error(tag, err);
  } else {
    suppressedErrs++;
  }
}

export class NativeServerImpl implements NativeServer {
  readonly native = true;
  readonly fallbackReason = null;
  readonly url: URL;
  private lib: NonNullable<ReturnType<typeof zigServerSymbols>>;
  private handle: bigint;
  private opts: NativeServeOptions;
  private running = true;
  // 256KiB: a 64KiB buffer capped echo (1KB body) dispatch batches
  // at ~62 items, below the 256 batch target; idle shrink below
  // returns it to 32KiB after load.
  private pollBuf = new Uint8Array(256 * 1024);
  private pollCap = 262144n;
  // Cached u32 view over pollBuf for dispatch (rebuilt only when
  // the buffer is replaced on grow/shrink).
  private poll32: Uint32Array | null = null;
  private poll32Buf: Uint8Array | null = null;
  // Mid-batch flush every N sync responses. A/B evidence: batch-end
  // flush (0) wins throughput and the buffer-full flush already
  // bounds respBuf, so 0 is the default; async completions keep
  // their own cap in afterQueue. YATTA_NATIVE_FLUSH_EVERY=N
  // re-enables mid-batch flushing for tail-latency tuning.
  private flushEvery = Number(process.env.YATTA_NATIVE_FLUSH_EVERY ?? 0) || 0;
  // Minor-GC cadence in dispatch batches (0 = never): request
  // churn grows the JSC heap to a high-water mark; periodic minor
  // GC keeps RSS nearer live work at a small pause cost.
  // 1000, not 4000: at 4000 batches of 64-256 the dynamic lane
  // held ~250k-1M dead JS objects before a minor GC — most of
  // its ~50MB RSS vs ~36MB fast lane (Google Studio audit).
  private gcBatches = Number(process.env.YATTA_NATIVE_GC_BATCHES ?? 1000) || 0;
  // Pointer-dispatch descriptors: 512 x 96 bytes, reused per batch.
  private descBuf = new Uint8Array(0);
  private desc32 = new Uint32Array(0);
  private pointerDispatch = false;
  private ptrToArrayBuffer: ((ptr: number, off: number, len: number) => ArrayBuffer) | null = null;
  private upgrades = new WeakMap<Request, PendingUpgrade>();
  // autoFastRoutes state (null config = off). Candidates hold
  // only a hash + repeat count; the promoting response itself
  // supplies the stored head/body copy.
  private autoCfg: { after: number; ttlMs: number; maxRoutes: number; safe: boolean } | null = null;
  private autoCandidates = new Map<string, { hash: string; count: number }>();
  private autoPromoted = new Map<
    string,
    { route: FastRouteResponse; bytes: number; timer: ReturnType<typeof setTimeout> }
  >();
  private autoPromotedBytes = 0;
  private autoInstalling = false;
  // Hot-path caches: safe-default observe otherwise pays
  // key alloc + regex + split + toLowerCase + 3 regexes on
  // EVERY dynamic GET forever (~3% measured), including
  // responses that can never promote. Ctx cache is keyed by
  // target (credential headers still checked per request);
  // rejected cache remembers key -> exact head that safe mode
  // rejected as undeclared-cacheable. Both bounded, cleared
  // wholesale when full (rare, correctness-neutral).
  private autoCtxCache = new Map<string, AutoObserveCtx | null>();
  private autoRejected = new Map<string, string>();
  private sockets = new Map<bigint, NativeWebSocketImpl>();
  private topics = new Map<string, Set<NativeWebSocketImpl>>();
  // Responses serialize straight into one reusable buffer (u32
  // count at [0..4], records after): no per-response allocation
  // and no copy on flush. Flushed synchronously over FFI, then
  // reset; async completions append between flushes.
  // 256KiB: at 32KiB a dispatch batch of small responses filled
  // the buffer mid-batch and forced a flush (which, on the
  // pointer lane, resumes connections and overwrites the conn
  // buffers unread request bodies still view) every ~200 items.
  private respBuf = new Uint8Array(256 * 1024);
  private resp32 = new Uint32Array(this.respBuf.buffer);
  private respLen = 4;
  private respCount = 0;
  private flushScheduled = false;
  private inDispatch = false;
  private asyncPending = 0;
  // Repeated request heads (keep-alive clients) parse once. Key is the
  // raw head; credential-bearing heads are never cached.
  private headCache = new Map<string, { headers: Record<string, string>; headersInst: Headers; host: string; wsKey: string }>();
  // Last-seen raw bytes -> decoded/parsed: keep-alive clients repeat
  // the identical head/target/peer every request; byte-compare is
  // cheaper than three TextDecoder calls + a Map hash of the head.
  private lastHeadBytes: Uint8Array | null = null;
  private lastHeadParsed: { headers: Record<string, string>; headersInst: Headers; host: string; wsKey: string } | null = null;
  private lastUrlScheme = "";
  private lastUrlHost = "";
  private lastUrlTarget = "";
  private lastUrl = "";
  private lastTargetBytes: Uint8Array | null = null;
  private lastTarget = "";
  private lastTargetCandidate: string | null = null;
  private lastPeerBytes: Uint8Array | null = null;
  private lastPeer = "";
  private lastPeerCandidate: string | null = null;
  private respHeadCache = new Map<string, Uint8Array>();
  private lastRespHead = "";
  private lastRespHeadBytes: Uint8Array | null = null;
  private respHeadBytes(head: string): Uint8Array {
    // Set-Cookie heads are encoded fresh and never retained.
    const cacheable = !hasSetCookieHead(head);
    if (cacheable && head === this.lastRespHead && this.lastRespHeadBytes)
      return this.lastRespHeadBytes;
    let bytes = cacheable ? this.respHeadCache.get(head) : undefined;
    if (!bytes) {
      bytes = encoder.encode(head);
      if (cacheable && head.length < 1024) {
        if (this.respHeadCache.size >= 256) {
          const oldest = this.respHeadCache.keys().next().value;
          if (oldest !== undefined) this.respHeadCache.delete(oldest);
        }
        this.respHeadCache.set(head, bytes);
      }
    }
    if (cacheable) {
      this.lastRespHead = head;
      this.lastRespHeadBytes = bytes;
    }
    return bytes;
  }

  constructor(
    lib: NonNullable<ReturnType<typeof zigServerSymbols>>,
    handle: bigint,
    readonly port: number,
    readonly hostname: string,
    opts: NativeServeOptions,
    startLoop = true,
  ) {
    this.lib = lib;
    this.handle = handle;
    this.opts = opts;
    this.rawOk =
      !opts.tls &&
      !opts._workerLane?.tls &&
      !opts._workerLane?.hasCacheRoutes &&
      !Object.values(opts.fastRoutes ?? {}).some((r) => r.cache);
    this.pointerDispatch =
      (opts.pointerDispatch ?? process.env.YATTA_NATIVE_POINTER_DISPATCH === "1") &&
      !opts.handlerWorkers;
    // Handler workers each own an impl over one shared Zig table:
    // promotion from several threads would race table reinstalls,
    // so autoFastRoutes is main-lane only.
    this.autoCfg =
      !opts._workerLane && typeof lib.yatta_server_set_fast_routes === "function"
        ? normalizeAutoFastRoutes(opts.autoFastRoutes)
        : null;
    if (this.pointerDispatch) {
      try {
        this.ptrToArrayBuffer = require("bun:ffi").toArrayBuffer;
        this.descBuf = new Uint8Array(512 * 96);
        this.desc32 = new Uint32Array(this.descBuf.buffer);
      } catch {
        this.pointerDispatch = false;
      }
    }
    this.url = new URL(
      `${opts.tls || opts._workerLane?.tls ? "https" : "http"}://${hostname}:${port}/`,
    );
    if (startLoop) void this.loop();
  }

  private handlerWorkerThreads: Worker[] = [];
  /** Internal: set once stop() begins so the respawn logic in
   *  nativeServe never revives a worker during shutdown. */
  stopping = false;
  private onStop?: () => void;
  setOnStop(fn: () => void): void { this.onStop = fn; }
  ready: Promise<void> = Promise.resolve();
  attachHandlerWorkers(workers: Worker[], ready?: Promise<void>): void {
    this.handlerWorkerThreads = workers;
    if (ready) this.ready = ready;
  }

  requestIP(req: Request) {
    const address = (req as any).__yattaPeer as string | undefined;
    if (!address) return null;
    return { address, port: 0, family: address.includes(":") ? "IPv6" : "IPv4" };
  }

  upgrade(req: Request, options?: { data?: any; headers?: Record<string, string> }): boolean {
    // WS events cannot route back to the opening worker.
    if (this.opts._workerLane) return false;
    const pending = (req as any).__yattaUpgrade as PendingUpgrade | undefined;
    if (!pending) return false;
    pending.data = options?.data;
    pending.headers = options?.headers;
    this.upgrades.set(req, pending);
    return true;
  }

  publish(topic: string, data: string | ArrayBufferView | ArrayBuffer): number {
    if (this.opts._workerLane)
      throw new Error("publish is not supported in handlerWorkers mode");
    return this.publishEncoded(topic, data, null);
  }

  /** Encode once, fan out to every subscriber: ws.send(data)
   *  per subscriber re-encoded the same string per socket. */
  private publishEncoded(
    topic: string,
    data: string | ArrayBufferView | ArrayBuffer,
    exclude: NativeWebSocketImpl | null,
  ): number {
    const subs = this.topics.get(topic);
    if (!subs) return 0;
    const opcode = typeof data === "string" ? 1 : 2;
    const bytes =
      typeof data === "string"
        ? encoder.encode(data)
        : ArrayBuffer.isView(data)
          ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
          : new Uint8Array(data);
    let sent = 0;
    for (const ws of subs) if (ws !== exclude) sent += ws.sendEncoded(opcode, bytes);
    return sent;
  }

  subscriberCount(topic: string): number {
    return this.topics.get(topic)?.size ?? 0;
  }

  stats(): string | null {
    if (!this.running) return null;
    const out = new Uint8Array(256);
    const n = Number(this.lib.yatta_server_stats(this.handle, out, BigInt(out.length)));
    return n > 0 ? decoder.decode(out.subarray(0, n)) : null;
  }

  /** Stop this thread's poll loop only (handler-worker shutdown:
   *  the parent owns the shared Zig handle). */
  stopPolling(): void {
    this.running = false;
  }

  async stop(force = false): Promise<void> {
    if (this.opts._workerLane) {
      // The parent owns the shared handle; stopping from one
      // worker would kill every sibling silently.
      console.warn("[native-server] server.stop() ignored in handler worker");
      return;
    }
    if (!this.running) return;
    this.running = false;
    this.stopping = true;
    for (const entry of this.autoPromoted.values()) clearTimeout(entry.timer);
    this.autoPromoted.clear();
    this.autoPromotedBytes = 0;
    this.autoCandidates.clear();
    this.autoCtxCache.clear();
    this.autoRejected.clear();
    this.onStop?.();
    this.onStop = undefined;
    const threads = this.handlerWorkerThreads;
    this.handlerWorkerThreads = [];
    // Stop accepting/responding first, then ask workers to exit
    // their poll loops; terminate only stragglers. Terminating
    // first killed in-flight handler responses mid-flight.
    this.lib.yatta_server_stop(this.handle, force ? 1 : 0);
    if (threads.length > 0) {
      await Promise.all(
        threads.map(
          (w) =>
            new Promise<void>((done) => {
              const timer = setTimeout(() => {
                w.terminate();
                done();
              }, force ? 50 : 500);
              w.onmessage = (event: MessageEvent) => {
                if ((event.data as any)?.stopped) {
                  clearTimeout(timer);
                  w.terminate();
                  done();
                }
              };
              try {
                w.postMessage({ type: "stop" });
              } catch {
                clearTimeout(timer);
                w.terminate();
                done();
              }
            }),
        ),
      );
    }
    for (const ws of this.sockets.values()) ws.markClosed();
    this.sockets.clear();
    this.topics.clear();
  }

  // -- internal, used by NativeWebSocketImpl --
  wsSend(id: bigint, opcode: number, data: Uint8Array): number {
    if (!this.running) return 0;
    const rc = this.lib.yatta_server_ws_send(this.handle, id, opcode, data, BigInt(data.length));
    return rc === 0 ? data.length : 0;
  }
  wsClose(id: bigint, code: number, reason: string): void {
    if (!this.running) return;
    // Control-frame payload cap is 125 bytes; the 2-byte code
    // leaves 123 for the reason. Truncate on a code-point
    // boundary instead of handing Zig an over-cap frame.
    let r = encoder.encode(reason);
    if (r.length > 123) {
      let kept = "";
      let keptBytes = 0;
      for (const ch of reason) {
        const n = encoder.encode(ch).length;
        if (keptBytes + n > 123) break;
        kept += ch;
        keptBytes += n;
      }
      r = encoder.encode(kept);
    }
    this.lib.yatta_server_ws_close(this.handle, id, code, r, BigInt(r.length));
  }
  topicJoin(topic: string, ws: NativeWebSocketImpl): void {
    let set = this.topics.get(topic);
    if (!set) this.topics.set(topic, (set = new Set()));
    set.add(ws);
  }
  topicLeave(topic: string, ws: NativeWebSocketImpl): void {
    const set = this.topics.get(topic);
    if (set) { set.delete(ws); if (set.size === 0) this.topics.delete(topic); }
  }
  topicPublish(topic: string, data: any, exclude: NativeWebSocketImpl): number {
    return this.publishEncoded(topic, data, exclude);
  }

  private lastActivityMs = 0;
  // 0 = busy, 1 = cheap idle release done, 2 = full idle GC done.
  // Starts at 2: a never-used server has nothing to release.
  private idleStage = 2;
  private dispatchBatches = 0;
  private prof = process.env.YATTA_NATIVE_PROFILE
    ? { pollMs: 0, dispatchMs: 0, batches: 0, items: 0, flushMs: 0, sendMs: 0, reqMs: 0, handlerMs: 0, finishMs: 0, textWallMs: 0 }
    : null;

  private async loop(): Promise<void> {
    try {
      await this.loopInner();
    } catch (err) {
      logError("[native-server:loop]", err);
    } finally {
      this.running = false;
      this.opts._workerLane?.onLoopExit?.();
    }
  }

  private async loopInner(): Promise<void> {
    while (this.running) {
      // Futex wait in Zig (2ms cap so JS timers still run): no
      // spin-polling a core away under load.
      const pt0 = this.prof ? performance.now() : 0;
      let n = Number(
        this.pointerDispatch
          ? this.lib.yatta_server_poll_wait_ptrs(this.handle, this.descBuf, 512n, 2)
          : this.lib.yatta_server_poll_wait(this.handle, this.pollBuf, this.pollCap, 2),
      );
      if (this.prof) this.prof.pollMs += performance.now() - pt0;
      if (n < 0) {
        if (n === -1) {
          // -needed is always < -cap; -1 is a dead/invalid handle
          // (e.g. stopped from another worker). Growing and
          // retrying spun a core forever.
          this.running = false;
          break;
        }
        if (!this.pointerDispatch) {
          const need = -n + 1024;
          if (need > 64 * 1024 * 1024) {
            // A single batch needing >64MiB is a protocol bug, not
            // a buffer to grow into: stop instead of spinning.
            logError("[native-server:poll]", new Error(`poll batch needs ${need} bytes`));
            this.running = false;
            break;
          }
          this.pollBuf = new Uint8Array(need);
          this.pollCap = BigInt(this.pollBuf.length);
        }
        continue;
      }
      if (this.pointerDispatch ? n === 0 : n <= 4) {
        // Two-stage idle release. Cheap stage at ~120ms of quiet
        // (burst over; batches under load arrive every few ms):
        // drop burst-sized JS caches and shrink buffers so a
        // resumed burst re-warms lazily. Full stage only at >=2s
        // of quiet: Bun.gc(true) + native trim return JSC arena /
        // conn pages, preserving the post-idle RSS, without paying
        // a full-GC pause for every short lull between bursts.
        const nowMs = Date.now();
        const quietMs = nowMs - this.lastActivityMs;
        const cheapMs = Number(process.env.YATTA_NATIVE_IDLE_GC_MS ?? 120) || 120;
        if (this.idleStage === 0 && quietMs >= cheapMs) {
          this.idleStage = 1;
          this.headCache.clear();
          this.respHeadCache.clear();
          this.singleHeadCache.clear();
          this.rawHeadCache.clear();
          this.lastHeadBytes = null;
          this.lastHeadParsed = null;
          this.lastTargetBytes = null;
          this.lastTargetCandidate = null;
          this.lastPeerBytes = null;
          this.lastPeerCandidate = null;
          this.lastRespHead = "";
          this.lastRespHeadBytes = null;
          this.lastSingleCt = null;
          this.lastSingleHead = "";
          this.lastSingleCtOk = false;
          this.lastRaw = null;
          this.lastRawCandidate = "";
          this.lastRawHead = null;
          this.lastRawBytes = null;
          this.lastRawBytesCandidate = null;
          this.lastRawParts = null;
          this.rawRepeatMisses = 0;
          this.lastUrlScheme = "";
          this.lastUrlHost = "";
          this.lastUrlTarget = "";
          this.lastUrl = "";
          if (this.pollBuf.length > 32768) { this.pollBuf = new Uint8Array(32768); this.pollCap = 32768n; }
          if (this.respCount > 0) this.flushResponses();
          if (this.respBuf.length > 256 * 1024) {
            this.respBuf = new Uint8Array(256 * 1024);
            this.resp32 = new Uint32Array(this.respBuf.buffer);
            this.respLen = 4;
          }
          if (process.env.YATTA_NATIVE_PROFILE) console.error("[idle-release]", JSON.stringify(process.memoryUsage()));
        }
        const fullMs = Math.max(
          cheapMs,
          Number(process.env.YATTA_NATIVE_IDLE_FULL_GC_MS ?? 2000) || 2000,
        );
        if (this.idleStage === 1 && quietMs >= fullMs) {
          this.idleStage = 2;
          // One full GC per idle period, ungated: heapUsed/
          // heapTotal stay under the old thresholds while JSC
          // arena/code-cache anon pages (the RSS gap vs Bun,
          // whose runtime GCs on idle itself) never return.
          (globalThis as any).Bun?.gc?.(true);
          // Native side too: shrink item pool + malloc_trim so
          // freed conn/item pages return to the OS with the heap.
          try { (this.lib as any).yatta_server_trim?.(this.handle); } catch {}
          if (process.env.YATTA_NATIVE_PROFILE) console.error("[idle-gc-after]", JSON.stringify(process.memoryUsage()));
        }
        await new Promise((r) => setImmediate(r));
        continue;
      }
      this.idleStage = 0;
      this.lastActivityMs = Date.now();
      const dt0 = this.prof ? performance.now() : 0;
      try {
        if (this.pointerDispatch) this.dispatchPointers(n);
        else this.dispatch(this.pollBuf, n);
      } catch (err) {
        // One bad item must not kill the poll loop (and, in
        // handlerWorkers mode, silently shrink the pool).
        logError("[native-server:dispatch]", err);
      }
      // Periodic minor GC: request/response churn otherwise grows
      // the JSC heap to a high-water mark RSS never returns from.
      // Flush finished responses BEFORE any GC pause or
      // macrotask yield: up to a batch of computed responses
      // otherwise sits in respBuf across an event-loop turn,
      // landing directly in p99.
      if (this.respCount > 0) this.flushResponses();
      this.dispatchBatches++;
      if (this.gcBatches > 0 && this.dispatchBatches % this.gcBatches === 0)
        (globalThis as any).Bun?.gc?.(false);
      // Macrotask yield under sustained load: timers, IO
      // completions and worker stop messages must not starve
      // behind an endless microtask/batch chain.
      if (this.dispatchBatches % 64 === 0)
        await new Promise((r) => setImmediate(r));
      if (this.prof) {
        this.prof.dispatchMs += performance.now() - dt0;
        this.prof.batches++;
        if (this.prof.batches % 200 === 0) console.error("[native-prof]", JSON.stringify(this.prof));
      }
      // Microtask hops only when an async handler/body read is in
      // flight; pure sync batches go straight back to epoll.
      if (this.asyncPending > 0) {
        await Promise.resolve();
        await Promise.resolve();
        if (this.respCount > 0) this.flushResponses();
      }
    }
  }

  private dispatch(buf: Uint8Array, len: number): void {
    this.inDispatch = true;
    if (this.poll32Buf !== buf) {
      this.poll32 = new Uint32Array(buf.buffer, buf.byteOffset, buf.length >> 2);
      this.poll32Buf = buf;
    }
    const u32 = this.poll32!;
    const flushEvery = this.flushEvery;
    const count = u32[0]!;
    let off = 4;
    // Batch-local dedupe mirrors the Zig poll serializer: flags
    // bit2/3/4 mean head/target/peer identical to the previous
    // HTTP item in this batch (bytes omitted).
    let prevParsed: { headers: Record<string, string>; headersInst: Headers; host: string; wsKey: string } | null = null;
    let prevTarget = "";
    let prevPeer = "";
    let prevMethod = "";
    try {
    for (let i = 0; i < count; i++) {
      const kind = buf[off]!;
      const flags = buf[off + 1]!;
      const w = off >> 2;
      const aLen = u32[w + 3]!;
      const bLen = u32[w + 4]!;
      const cLen = u32[w + 5]!;
      const headLen = u32[w + 6]!;
      const bodyLen = u32[w + 7]!;
      const aOff = off + 32;
      const bOff = aOff + aLen;
      const cOff = bOff + bLen;
      const headOff = cOff + cLen;
      const bodyOff = headOff + headLen;
      off = (bodyOff + bodyLen + 3) & ~3;
      if (kind === 1) {
        const method = flags & 64 ? prevMethod : internMethod(buf, aOff, aLen);
        prevMethod = method;
        const target = flags & 8 ? prevTarget : this.decodeCached(buf.subarray(bOff, bOff + bLen), "target");
        const peer = flags & 16 ? prevPeer : this.decodeCached(buf.subarray(cOff, cOff + cLen), "peer");
        prevTarget = target;
        prevPeer = peer;
        if ((flags & 4) && !prevParsed) {
          // Dedupe says "same head as previous item" but that
          // item threw before returning its parse (or the batch
          // opened deduped): the head bytes are not in this
          // batch, so serving with an older item's headers (or
          // empty ones) would be wrong. 500 this item; a later
          // non-deduped item re-establishes prevParsed.
          try { this.queueResponse(u32[w+1]!, u32[w+2]!, 500, "content-type: text/plain", encoder.encode("server error"), 0); } catch {}
        } else {
        try { prevParsed = this.handleHttp(
          u32[w + 1]!,
          u32[w + 2]!,
          flags,
          method,
          target,
          peer,
          flags & 4 ? null : buf.subarray(headOff, headOff + headLen),
          bodyLen > 0 ? buf.subarray(bodyOff, bodyOff + bodyLen) : EMPTY_BODY,
          flags & 4 ? prevParsed : null,
        ); } catch (err) {
          // A throw on a non-deduped head loses that head's
          // parse: invalidate, or the next deduped item (same
          // head as the thrower) inherits an older head.
          if (!(flags & 4)) prevParsed = null;
          logError("[native-server:dispatch]", err); try { this.queueResponse(u32[w+1]!, u32[w+2]!, 500, "content-type: text/plain", encoder.encode("server error"), 0); } catch {}
        }
        }
      } else {
        const id = BigInt(u32[w + 1]!) + (BigInt(u32[w + 2]!) << 32n);
        this.handleWsEvent(kind, flags, id, buf.subarray(bodyOff, bodyOff + bodyLen));
      }
      // Serialized lane only: poll bytes are copies, so flushing
      // (which resumes connections in Zig) cannot invalidate the
      // rest of this batch. Pointer descriptors view conn buffers
      // directly, so that lane keeps batch-end flush.
      if (flushEvery > 0 && this.respCount >= flushEvery) this.flushResponses();
    }
    } finally {
      // A throw mid-batch must not leave inDispatch stuck true
      // (async completions would stall forever) or unread
      // bodies pointing at overwritten poll/native memory.
      this.snapshotDispatchBodies();
      this.inDispatch = false;
    }
  }

  // Pointer dispatch: descriptors point at Zig-owned slices; view
  // only what dedupe did not omit (repeated GET batches view
  // nothing after the first item). Body views follow the same
  // contract as serialized slices: unread bodies copy at batch end.
  private dispatchPointers(count: number): void {
    this.inDispatch = true;
    const buf = this.descBuf;
    const d32 = this.desc32;
    const toArrayBuffer = this.ptrToArrayBuffer!;
    let prevParsed: { headers: Record<string, string>; headersInst: Headers; host: string; wsKey: string } | null = null;
    let prevTarget = "";
    let prevPeer = "";
    let prevMethod = "";
    const sliceAt = (off: number, slot: number): Uint8Array => {
      const w = off / 4 + 4 + slot * 4;
      const len = d32[w + 2]!;
      if (len === 0) return EMPTY_BODY;
      const ptr = d32[w]! + d32[w + 1]! * 4294967296;
      return new Uint8Array(toArrayBuffer(ptr, 0, len));
    };
    try {
    for (let i = 0; i < count; i++) {
      const off = i * 96;
      const kind = buf[off]!;
      const flags = buf[off + 1]!;
      if (kind === 1) {
        let method = prevMethod;
        if (!(flags & 64)) {
          const a = sliceAt(off, 0);
          method = internMethod(a, 0, a.length);
        }
        prevMethod = method;
        const target = flags & 8 ? prevTarget : this.decodeCached(sliceAt(off, 1), "target");
        const peer = flags & 16 ? prevPeer : this.decodeCached(sliceAt(off, 2), "peer");
        prevTarget = target;
        prevPeer = peer;
        if ((flags & 4) && !prevParsed) {
          // Same-head dedupe with no surviving parse (previous
          // item threw): head bytes are not reachable here.
          try { this.queueResponse(d32[off/4+2]!, d32[off/4+3]!, 500, "content-type: text/plain", encoder.encode("server error"), 0); } catch {}
        } else {
        try { prevParsed = this.handleHttp(
          d32[off / 4 + 2]!,
          d32[off / 4 + 3]!,
          flags,
          method,
          target,
          peer,
          flags & 4 ? null : sliceAt(off, 3),
          sliceAt(off, 4),
          flags & 4 ? prevParsed : null,
        ); } catch (err) {
          if (!(flags & 4)) prevParsed = null;
          logError("[native-server:dispatch]", err); try { this.queueResponse(d32[off/4+2]!, d32[off/4+3]!, 500, "content-type: text/plain", encoder.encode("server error"), 0); } catch {}
        }
        }
      } else {
        const id = BigInt(d32[off / 4 + 2]!) + (BigInt(d32[off / 4 + 3]!) << 32n);
        this.handleWsEvent(kind, flags, id, sliceAt(off, 4));
      }
    }
    } finally {
      // A throw mid-batch must not leave inDispatch stuck true
      // (async completions would stall forever) or unread
      // bodies pointing at overwritten poll/native memory.
      this.snapshotDispatchBodies();
      this.inDispatch = false;
    }
  }

  // Candidate-then-cache: a value is sliced into the last-seen
  // slot only on its second sighting. Varied targets/peers pay
  // the decode they need anyway, never a slice that the next
  // request immediately evicts.
  private decodeCached(bytes: Uint8Array, which: "target" | "peer"): string {
    if (which === "target") {
      if (this.lastTargetBytes !== null && bytesEqual(this.lastTargetBytes, bytes))
        return this.lastTarget;
      const s = decoder.decode(bytes);
      if (s === this.lastTargetCandidate) {
        this.lastTargetBytes = bytes.slice();
        this.lastTarget = s;
        this.lastTargetCandidate = null;
      } else {
        this.lastTargetCandidate = s;
      }
      return s;
    }
    if (this.lastPeerBytes !== null && bytesEqual(this.lastPeerBytes, bytes))
      return this.lastPeer;
    const s = decoder.decode(bytes);
    if (s === this.lastPeerCandidate) {
      this.lastPeerBytes = bytes.slice();
      this.lastPeer = s;
      this.lastPeerCandidate = null;
    } else {
      this.lastPeerCandidate = s;
    }
    return s;
  }

  private handleWsEvent(kind: number, flags: number, id: bigint, body: Uint8Array): void {
    const ws = this.sockets.get(id);
    if (!ws) return;
    const handlers = this.opts.websocket;
    try {
      if (kind === 2) {
        handlers?.message?.(ws, flags === 1 ? decoder.decode(body) : Buffer.from(body));
      } else if (kind === 3) {
        const code = body.length >= 2 ? (body[0]! << 8) | body[1]! : 1006;
        const reason = body.length > 2 ? decoder.decode(body.subarray(2)) : "";
        this.sockets.delete(id);
        ws.markClosed();
        handlers?.close?.(ws, code, reason);
      } else if (kind === 4) {
        handlers?.ping?.(ws, Buffer.from(body));
      } else if (kind === 5) {
        handlers?.pong?.(ws, Buffer.from(body));
      }
    } catch (err) {
      logError("[native-server:websocket]", err);
    }
  }

  // Not async: async-function layers allocate a promise per request
  // on the hot path. Sync handlers complete synchronously; async
  // handlers chain with .then exactly once.
  private errorResponse(err: unknown): Response {
    if (this.opts.error) {
      try {
        return this.opts.error(
          err instanceof Error ? err : new Error(String(err)),
        );
      } catch (errorErr) {
        logError("[native-server:error-handler]", errorErr);
      }
    } else {
      logError("[native-server:error]", err);
    }
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }

  private handleHttp(
    idLo: number,
    idHi: number,
    flags: number,
    method: string,
    target: string,
    peer: string,
    headBytes: Uint8Array | null,
    body: Uint8Array,
    preParsed: { headers: Record<string, string>; headersInst: Headers; host: string; wsKey: string } | null,
  ): { headers: Record<string, string>; headersInst: Headers; host: string; wsKey: string } {
    const profT0 = this.prof ? performance.now() : 0;
    const isTls = (flags & 1) !== 0;
    const isUpgrade = (flags & 2) !== 0;
    let cached = preParsed ?? undefined;
    if (!cached && headBytes !== null) {
      cached =
        this.lastHeadBytes !== null && bytesEqual(this.lastHeadBytes, headBytes)
          ? this.lastHeadParsed ?? undefined
          : undefined;
    }
    const rawHead = cached || headBytes === null ? "" : decoder.decode(headBytes);
    if (!cached) cached = this.headCache.get(rawHead);
    if (!cached) {
      const headers: Record<string, string> = Object.create(null);
      const fallbackHost = `${this.hostname}:${this.port}`;
      let host = fallbackHost;
      let wsKey = "";
      for (const line of rawHead.split("\r\n").slice(1)) {
        const colon = line.indexOf(":");
        if (colon <= 0) continue;
        const name = line.slice(0, colon).trim().toLowerCase();
        const value = line.slice(colon + 1).trim();
        // Invalid host tokens (space/@/control/delimiters, bad
        // port) fall back to the listen authority instead of
        // splicing attacker text into req.url. Cache-miss only:
        // cached parses already carry a validated host.
        if (name === "host") host = isValidHostToken(value) ? value : fallbackHost;
        if (name === "sec-websocket-key") wsKey = value;
        // Bun parity: content-length / connection /
        // transfer-encoding stay visible to handlers. The head
        // cache key is the raw head, so differing framing values
        // are differing entries — no stale length can be served.
        headers[name] = headers[name] ? `${headers[name]}, ${value}` : value;
      }
      cached = { headers, headersInst: new Headers(headers), host, wsKey };
      const sensitive = "authorization" in headers || "cookie" in headers;
      if (!sensitive) {
        this.lastHeadBytes = headBytes!.slice();
        this.lastHeadParsed = cached;
      }
      if (!sensitive && rawHead.length < 4096) {
        if (this.headCache.size >= 512) {
          const oldest = this.headCache.keys().next().value;
          if (oldest !== undefined) this.headCache.delete(oldest);
        }
        this.headCache.set(rawHead, cached);
      }
    }
    const { headersInst, host, wsKey } = cached;
    const scheme = isTls ? "https" : "http";
    // Keep-alive clients repeat scheme+host+target: cache the built
    // URL string (Request still parses it, we skip the template).
    let url: string;
    if (scheme === this.lastUrlScheme && host === this.lastUrlHost && target === this.lastUrlTarget) {
      url = this.lastUrl;
    } else {
      if (target.startsWith("http://") || target.startsWith("https://")) {
        // Absolute-form: accept only a clean authority (no
        // userinfo spoofing); otherwise rebuild from the Host
        // header and the parsed path.
        const authority = target.slice(target.indexOf("://") + 3).split(/[/?#]/)[0]!;
        if (isValidHostToken(authority)) {
          url = target;
        } else {
          try {
            const u = new URL(target);
            url = `${scheme}://${host}${u.pathname}${u.search}`;
          } catch {
            url = `${scheme}://${host}/`;
          }
        }
      } else {
        // Origin-form, including a "//..." target: it stays a
        // path on our authority, never a scheme-relative host.
        url = `${scheme}://${host}${target.startsWith("/") ? target : `/${target}`}`;
      }
      this.lastUrlScheme = scheme;
      this.lastUrlHost = host;
      this.lastUrlTarget = target;
      this.lastUrl = url;
    }
    // Body bytes slice the poll buffer, which the next dispatch
    // overwrites. Handlers that read the body synchronously (the
    // common echo/JSON shape) decode from the slice with no copy;
    // dispatch() copies bodies still unread at batch end.
    const req: Request = new (LightRequest as any)(
      url,
      method,
      headersInst,
      body.length > 0 ? body : EMPTY_BODY,
      peer,
    );
    if (body.length > 0) this.dispatchBodies.push(req);
    if (isUpgrade) {
      (req as any).__yattaUpgrade = { id: BigInt(idLo) + (BigInt(idHi) << 32n), data: undefined, key: wsKey, peer } satisfies PendingUpgrade;
    }
    const autoCtx = this.autoObserveCtx(method, target, isUpgrade, cached.headers);
    if (this.prof) this.prof.reqMs += performance.now() - profT0;
    const profT1 = this.prof ? performance.now() : 0;
    let maybe: Response | Promise<Response> | undefined;
    try {
      maybe = this.opts.fetch(req, this);
    } catch (err) {
      maybe = this.errorResponse(err);
    }
    if (this.prof) this.prof.handlerMs += performance.now() - profT1;
    const profT2 = this.prof ? performance.now() : 0;
    if (
      maybe !== undefined &&
      !(maybe instanceof Response) &&
      typeof (maybe as any)?.then !== "function"
    ) {
      maybe = this.errorResponse(
        new Error("fetch handler returned a non-Response value"),
      );
    }
    if (maybe !== undefined && !(maybe instanceof Response)) {
      this.asyncPending++;
      (maybe as Promise<Response>).then(
        (res) => { this.asyncPending--; this.finishHttp(idLo, idHi, isUpgrade, req, peer, res, (flags & 32) !== 0, method === "HEAD", autoCtx); },
        (err) => {
          this.asyncPending--;
          this.finishHttp(idLo, idHi, isUpgrade, req, peer, this.errorResponse(err), (flags & 32) !== 0, method === "HEAD", autoCtx);
        },
      );
      if (this.prof) this.prof.finishMs += performance.now() - profT2;
      return cached!;
    }
    if (!isUpgrade && maybe) {
      if (!this.inlineFinish(idLo, idHi, maybe, (flags & 32) !== 0, method === "HEAD", autoCtx))
        this.sendResponse(idLo, idHi, maybe, (flags & 32) !== 0, method === "HEAD", autoCtx);
    } else this.finishHttp(idLo, idHi, isUpgrade, req, peer, maybe, (flags & 32) !== 0, method === "HEAD", autoCtx);
    if (this.prof) this.prof.finishMs += performance.now() - profT2;
    return cached!;
  }

  // Inline finish for the common shape (raw lane, 0-1 headers,
  // body already resolved): skips sendResponse + sendResponseBody
  // layers and the res.body getter per request. Anything else
  // returns false and the full path runs untouched. Async
  // completions (echo) use the same lane as sync handlers.
  // Body extraction is res.bytes() + Bun.peek: measured ~1.2us/req
  // cheaper than res.text() + peek + encodeInto (the promise and
  // the UTF-8 encode both vanish; string/JSON/binary bodies are
  // already bytes inside Bun). bytes() consumes the body, so the
  // SSE exclusion is decided before calling it. Declared-length/
  // stream-mark headers make hcount 2+, so those shapes never
  // reach this lane. A user ReadableStream is indistinguishable
  // from a string body before consuming it (both expose a
  // ReadableStream .body, and bytes() locks it so it cannot be
  // cancelled or capped afterwards): the hot shapes
  // Response.json/text/echo produce keep the sync bytes() lane,
  // every other single-header shape goes through a bounded
  // reader that streams past 1MiB instead of buffering whole.
  private inlineFinish(idLo: number, idHi: number, res: Response, keepAlive: boolean, isHead = false, autoCtx: AutoObserveCtx | null = null): boolean {
    if (!this.rawOk || typeof (res as any).bytes !== "function") return false;
    // No-body statuses: never buffer a stream just to discard it.
    if (res.status === 204 || res.status === 304 || (res.status >= 100 && res.status < 200))
      return false;
    const hdrs = res.headers;
    const hcount = (hdrs as any).count as number | undefined;
    if (hcount !== 0 && hcount !== 1) return false;
    const ct = hcount === 1 ? hdrs.get("content-type") : null;
    if (hcount === 1 && !ct) return false;
    let head = "";
    if (ct) {
      // Fleets repeat one content-type: the last-seen shortcut
      // carries its classification, skipping the string scan.
      if (ct === this.lastSingleCt && this.lastSingleCtOk) head = this.lastSingleHead;
      else {
        if (ct.toLowerCase().includes("text/event-stream")) return false;
        head = this.singleHeadCache.get(ct) ?? `content-type: ${ct}`;
        if (!this.singleHeadCache.has(ct) && this.singleHeadCache.size < 64)
          this.singleHeadCache.set(ct, head);
        this.lastSingleCt = ct;
        this.lastSingleHead = head;
        this.lastSingleCtOk = true;
      }
    }
    const status = res.status;
    const hotShape =
      isHead || hcount === 0 || ct === "application/json" || ct === "text/plain;charset=utf-8";
    if (!hotShape && res.body) {
      this.inlineStreamCap(idLo, idHi, res, head, keepAlive, autoCtx);
      return true;
    }
    let peeked: any; try { peeked = (globalThis as any).Bun?.peek?.((res as any).bytes()); } catch { return false; }
    if (peeked instanceof Uint8Array) {
      this.queueResponseBytes(idLo, idHi, status, head, peeked, keepAlive, isHead, autoCtx);
    } else if (peeked && typeof peeked.then === "function") {
      this.asyncPending++;
      void (peeked as Promise<Uint8Array>).then(
        (bytes) => {
          this.asyncPending--;
          this.queueResponseBytes(idLo, idHi, status, head, bytes, keepAlive, isHead, autoCtx);
        },
        (err) => {
          this.asyncPending--;
          logError("[native-server:body]", err);
          this.queueResponse(idLo, idHi, 500, "content-type: text/plain", encoder.encode("server error"), 0);
        },
      );
    } else {
      this.queueResponseBytes(idLo, idHi, status, head, EMPTY_BODY, keepAlive, isHead, autoCtx);
    }
    return true;
  }

  /** Bounded body read for non-hot inline shapes: accumulate
   *  up to 1MiB (then queue as one buffered response, exactly
   *  like bytes()); past the cap, queue a stream-start and pump
   *  the buffered prefix + remainder chunked, so an unbounded
   *  or infinite stream never buffers whole in JS. */
  private inlineStreamCap(
    idLo: number,
    idHi: number,
    res: Response,
    head: string,
    keepAlive: boolean,
    autoCtx: AutoObserveCtx | null,
  ): void {
    const status = res.status;
    const reader = res.body!.getReader();
    this.asyncPending++;
    void (async () => {
      const chunks: Uint8Array[] = [];
      let total = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value || value.length === 0) continue;
          chunks.push(value);
          total += value.length;
          if (total > 1024 * 1024) {
            this.queueResponse(idLo, idHi, status, head, new Uint8Array(0), 1);
            void this.pumpStream(
              BigInt(idLo) + (BigInt(idHi) << 32n),
              reader,
              false,
              chunks,
            );
            return;
          }
        }
        const body =
          chunks.length === 1
            ? chunks[0]!
            : (() => {
                const out = new Uint8Array(total);
                let off = 0;
                for (const chunk of chunks) {
                  out.set(chunk, off);
                  off += chunk.length;
                }
                return out;
              })();
        this.queueResponseBytes(idLo, idHi, status, head, body, keepAlive, false, autoCtx);
      } catch (err) {
        logError("[native-server:body]", err);
        try {
          this.queueResponse(idLo, idHi, 500, "content-type: text/plain", encoder.encode("server error"), 0);
        } catch {}
      } finally {
        this.asyncPending--;
      }
    })();
  }

  // Raw prebuilt head+body from already-encoded body bytes: two
  // native copies into respBuf, no encode, no head build. The
  // full head (with exact content-length) is cached last-seen;
  // fleets repeat status+type+length every response.
  private lastRawHead: { status: number; head: string; keepAlive: boolean; bodyLen: number; bytes: Uint8Array } | null = null;
  // Repeated small body (health/JSON fleets): one copy of the
  // cached raw response instead of head+body two copies. The
  // memcmp is JS, so only small bodies qualify; large/echo
  // bodies take the native two-copy path below. Populated only
  // on a repeat sighting, varied bodies never pay the slice.
  private lastRawBytes: { status: number; head: string; keepAlive: boolean; body: Uint8Array; raw: Uint8Array } | null = null;
  private lastRawBytesCandidate: Uint8Array | null = null;
  private rawRepeatMisses = 0;
  // Last-seen raw head parts: fleets repeat status+head+keepAlive,
  // so the common path skips the template-string cache key and
  // the Map hash. Set-Cookie heads are never retained here or in
  // rawHeadCache (encoded fresh per response).
  private lastRawParts: { status: number; head: string; keepAlive: boolean; parts: RawHeadParts } | null = null;
  private rawHeadParts(status: number, head: string, keepAlive: boolean): RawHeadParts {
    const last = this.lastRawParts;
    if (last && last.status === status && last.head === head && last.keepAlive === keepAlive)
      return last.parts;
    const cacheable = !hasSetCookieHead(head);
    const cacheKey = `${status}\0${keepAlive ? 1 : 0}\0${head}`;
    let parts = cacheable ? this.rawHeadCache.get(cacheKey) : undefined;
    if (!parts) {
      const reason =
        status === 200 ? "OK" : status === 201 ? "Created" : status === 204 ? "No Content"
        : status === 301 ? "Moved Permanently" : status === 302 ? "Found"
        : status === 304 ? "Not Modified" : status === 400 ? "Bad Request"
        : status === 401 ? "Unauthorized" : status === 403 ? "Forbidden"
        : status === 404 ? "Not Found" : status === 500 ? "Internal Server Error" : "";
      const pre = `HTTP/1.1 ${status} ${reason}\r\n${head ? head + "\r\n" : ""}content-length: `;
      const post = `\r\nconnection: ${keepAlive ? "keep-alive" : "close"}\r\nserver: yatta-native\r\n\r\n`;
      // Pre-encoded once per cached head: the miss path writes
      // pre + digits + post straight into respBuf. Byte lengths
      // (not UTF-16 .length) size the head — a non-ASCII header
      // value encodes longer than it counts, and sizing by
      // .length truncated the trailing CRLFCRLF.
      parts = { pre, post, preBytes: encoder.encode(pre), postBytes: encoder.encode(post) };
      if (cacheable && this.rawHeadCache.size < 128) this.rawHeadCache.set(cacheKey, parts);
    }
    if (cacheable) this.lastRawParts = { status, head, keepAlive, parts };
    return parts;
  }
  private queueResponseBytes(idLo: number, idHi: number, status: number, head: string, body: Uint8Array, keepAlive = false, isHead = false, autoCtx: AutoObserveCtx | null = null): void {
    if (!this.rawOk) {
      // Classic lane: Zig suppresses HEAD/no-body bodies itself and
      // needs body.len for the HEAD content-length.
      this.queueResponse(idLo, idHi, status, head, body, 0, autoCtx);
      return;
    }
    // Raw lane writes bytes verbatim: 204/304/1xx must carry no
    // content-length/body, HEAD keeps content-length but no body,
    // or keep-alive framing corrupts (RFC 9110).
    if (status === 204 || status === 304 || (status >= 100 && status < 200)) {
      this.queueResponse(idLo, idHi, status, head, EMPTY_BODY, 0);
      return;
    }
    const wireBody = isHead ? EMPTY_BODY : body;
    const cacheable = !hasSetCookieHead(head);
    if (cacheable && !isHead && body.length <= 256) {
      const lr = this.lastRawBytes;
      if (lr && lr.status === status && lr.head === head && lr.keepAlive === keepAlive && bytesEqual(lr.body, body)) {
        this.rawRepeatMisses = 0;
        const recLen = 20 + lr.raw.length;
        if (this.respLen + recLen + 3 > this.respBuf.length) {
          if (this.respCount > 0) this.flushResponses();
          if (4 + recLen + 3 > this.respBuf.length) {
            const grown = new Uint8Array((Math.max(this.respBuf.length * 2, 4 + recLen + 3) + 3) & ~3);
            grown.set(this.respBuf.subarray(0, this.respLen));
            this.respBuf = grown;
            this.resp32 = new Uint32Array(grown.buffer);
          }
        }
        const off = this.respLen;
        const r32 = this.resp32; const w = off >> 2;
        r32[w] = idLo; r32[w + 1] = idHi;
        r32[w + 2] = status | (16 << 16); r32[w + 3] = 0;
        r32[w + 4] = lr.raw.length;
        this.respBuf.set(lr.raw, off + 20);
        this.respLen = (off + recLen + 3) & ~3;
        this.respCount += 1;
        this.afterQueue();
        if (autoCtx) this.observeAuto(autoCtx, status, head, body);
        return;
      }
    }
    const last = this.lastRawHead;
    const lastHit =
      cacheable && last && last.status === status && last.head === head && last.keepAlive === keepAlive && last.bodyLen === body.length
        ? last.bytes
        : null;
    const parts = lastHit ? null : this.rawHeadParts(status, head, keepAlive);
    const headLen = lastHit
      ? lastHit.length
      : parts!.preBytes.length + String(body.length).length + parts!.postBytes.length;
    const recLen = 20 + headLen + wireBody.length;
    if (this.respLen + recLen + 3 > this.respBuf.length) {
      if (this.respCount > 0) this.flushResponses();
      if (4 + recLen + 3 > this.respBuf.length) {
        const grown = new Uint8Array((Math.max(this.respBuf.length * 2, 4 + recLen + 3) + 3) & ~3);
        grown.set(this.respBuf.subarray(0, this.respLen));
        this.respBuf = grown;
        this.resp32 = new Uint32Array(grown.buffer);
      }
    }
    const off = this.respLen;
    const r32 = this.resp32; const w = off >> 2;
    r32[w] = idLo; r32[w + 1] = idHi;
    r32[w + 2] = status | (16 << 16); r32[w + 3] = 0;
    r32[w + 4] = headLen + wireBody.length;
    if (lastHit) {
      this.respBuf.set(lastHit, off + 20);
    } else {
      this.respBuf.set(parts!.preBytes, off + 20);
      encoder.encodeInto(String(body.length), this.respBuf.subarray(off + 20 + parts!.preBytes.length));
      this.respBuf.set(parts!.postBytes, off + 20 + headLen - parts!.postBytes.length);
      if (cacheable)
        this.lastRawHead = {
          status, head, keepAlive, bodyLen: body.length,
          bytes: this.respBuf.slice(off + 20, off + 20 + headLen),
        };
    }
    if (wireBody.length > 0) this.respBuf.set(wireBody, off + 20 + headLen);
    this.respLen = (off + recLen + 3) & ~3;
    if (cacheable && !isHead && body.length <= 256) {
      // Adaptive backoff: unique small JSON ({"id":n}) otherwise
      // pays a slice + memcmp per request at 0% hit rate. Probe
      // every request for the first 16 misses, then 1-in-64;
      // constant bodies still populate on the second sighting.
      if (++this.rawRepeatMisses < 16 || (this.rawRepeatMisses & 63) === 0) {
        if (this.lastRawBytesCandidate && bytesEqual(this.lastRawBytesCandidate, body)) {
          this.rawRepeatMisses = 0;
          this.lastRawBytes = {
            status, head, keepAlive,
            body: body.slice(),
            raw: this.respBuf.slice(off + 20, off + recLen),
          };
        } else {
          this.lastRawBytesCandidate = body.slice();
        }
      }
    }
    this.respCount += 1;
    this.afterQueue();
    if (autoCtx) this.observeAuto(autoCtx, status, head, body);
  }

  private finishHttp(
    idLo: number,
    idHi: number,
    isUpgrade: boolean,
    req: Request,
    peer: string,
    res: Response | undefined,
    keepAlive = false,
    isHead = false,
    autoCtx: AutoObserveCtx | null = null,
  ): void {
    const upgrade = isUpgrade ? this.upgrades.get(req) : undefined;
    if (upgrade) {
      const accept = createHash("sha1").update(upgrade.key + WS_GUID).digest("base64");
      let head = `upgrade: websocket\r\nconnection: Upgrade\r\nsec-websocket-accept: ${accept}`;
      if (upgrade.headers) {
        for (const [k, v] of Object.entries(upgrade.headers)) head += `\r\n${k}: ${v}`;
      }
      const ws = new NativeWebSocketImpl(this, upgrade.id, upgrade.data, peer);
      this.sockets.set(upgrade.id, ws);
      this.queueResponse(idLo, idHi, 101, head, new Uint8Array(0), 0);
      // Open after the 101 response flushes (microtask queued by
      // queueResponse runs first), or a welcome frame sent from
      // open() would reach the client before the upgrade response.
      queueMicrotask(() => {
        try {
          this.opts.websocket?.open?.(ws);
        } catch (err) {
          logError("[native-server:websocket]", err);
        }
      });
      return;
    }
    if (!res) {
      this.queueResponse(idLo, idHi, 404, "content-type: text/plain", encoder.encode("not found"), 0);
      return;
    }
    // Async handlers (and error handlers) can resolve to a
    // non-Response: answer 500 instead of hanging the client.
    if (!(res instanceof Response)) res = this.errorResponse(new Error("fetch handler returned a non-Response value"));
    try {
      if (!this.inlineFinish(idLo, idHi, res, keepAlive, isHead, autoCtx)) this.sendResponse(idLo, idHi, res, keepAlive, isHead, autoCtx);
    } catch (err) {
      logError("[native-server:finish]", err);
      try { this.queueResponse(idLo, idHi, 500, "content-type: text/plain", encoder.encode("server error"), 0); } catch {}
    }
  }

  private singleHeadCache = new Map<string, string>();
  private lastSingleCt: string | null = null;
  private lastSingleHead = "";
  private lastSingleCtOk = false;
  private dispatchBodies: any[] = [];
  private lastCt: string | null = null;
  private lastCtText = false;

  private sendResponse(idLo: number, idHi: number, res: Response, keepAlive = false, isHead = false, autoCtx: AutoObserveCtx | null = null): void {
    // Fast path: single content-type header (Response.json/text),
    // the overwhelmingly common shape. headers.count is a Bun
    // extension; fall through to forEach when unavailable.
    const hcount = (res.headers as any).count as number | undefined;
    if (hcount === 1 || hcount === 0) {
      const ct = hcount === 1 ? res.headers.get("content-type") : null;
      if (hcount === 0 || ct) {
        // Last-content-type shortcut: fleets repeat one type, skip
        // the Map hash on the hot path.
        let head = "";
        if (ct) {
          if (ct === this.lastSingleCt) {
            head = this.lastSingleHead;
          } else {
            head = this.singleHeadCache.get(ct) ?? `content-type: ${ct}`;
            if (!this.singleHeadCache.has(ct) && this.singleHeadCache.size < 64)
              this.singleHeadCache.set(ct, head);
            this.lastSingleCt = ct;
            this.lastSingleHead = head;
            this.lastSingleCtOk = false;
          }
        }
        this.sendResponseBody(idLo, idHi, res, head, ct ?? "", 0, false, keepAlive, isHead, autoCtx);
        return;
      }
    }
    const headLines: string[] = [];
    let contentType = "";
    let declared = 0;
    let hasSetCookie = false;
    let streamMark = false;
    let headerCount = 0;
    res.headers.forEach((value, name) => {
      headerCount++;
      if (name === "content-type") contentType = value;
      else if (name === "content-length") declared = Number(value) || 0;
      else if (name === "set-cookie") hasSetCookie = true;
      if (name === "content-length" || name === "transfer-encoding" || name === "connection") return;
      if (name === "x-yatta-stream") { streamMark = value === "1"; return; }
      headLines.push(`${name}: ${value}`);
    });
    const setCookies = hasSetCookie
      ? ((res.headers as any).getSetCookie?.() as string[] | undefined)
      : undefined;
    if (setCookies && setCookies.length > 0) {
      // forEach already emitted a combined set-cookie on some runtimes;
      // replace it with the individual cookies.
      const filtered = headLines.filter((l) => !l.toLowerCase().startsWith("set-cookie:"));
      headLines.length = 0;
      headLines.push(...filtered);
      for (const cookie of setCookies) headLines.push(`set-cookie: ${cookie}`);
    }
    let head: string;
    if (headerCount === 1 && contentType && headLines.length === 1) {
      // The overwhelmingly common shape (Response.json / text):
      // one content-type header, cached head string.
      head = this.singleHeadCache.get(contentType) ?? "";
      if (!head) {
        head = `content-type: ${contentType}`;
        if (this.singleHeadCache.size < 64) this.singleHeadCache.set(contentType, head);
      }
    } else {
      head = headLines.join("\r\n");
    }
    this.sendResponseBody(idLo, idHi, res, head, contentType, declared, streamMark, keepAlive, isHead, autoCtx);
  }

  // HEAD response head with the declared content-length and no
  // wire body. Raw lane writes the prebuilt head verbatim;
  // classic lane (TLS/cache) lets Zig derive content-length from
  // a dummy body it suppresses for HEAD (capped: past 16MiB the
  // length rides in the head instead of an allocation).
  private queueHeadOnly(
    idLo: number,
    idHi: number,
    status: number,
    head: string,
    declared: number,
    keepAlive: boolean,
  ): void {
    if (declared > 0 && this.rawOk) {
      const parts = this.rawHeadParts(status, head, keepAlive);
      const headLen = parts.preBytes.length + String(declared).length + parts.postBytes.length;
      const recLen = 20 + headLen;
      if (this.respLen + recLen + 3 > this.respBuf.length) {
        if (this.respCount > 0) this.flushResponses();
        if (4 + recLen + 3 > this.respBuf.length) {
          const grown = new Uint8Array((Math.max(this.respBuf.length * 2, 4 + recLen + 3) + 3) & ~3);
          grown.set(this.respBuf.subarray(0, this.respLen));
          this.respBuf = grown;
          this.resp32 = new Uint32Array(grown.buffer);
        }
      }
      const off = this.respLen;
      const r32 = this.resp32; const w = off >> 2;
      r32[w] = idLo; r32[w + 1] = idHi;
      r32[w + 2] = status | (16 << 16); r32[w + 3] = 0;
      r32[w + 4] = headLen;
      this.respBuf.set(parts.preBytes, off + 20);
      encoder.encodeInto(String(declared), this.respBuf.subarray(off + 20 + parts.preBytes.length));
      this.respBuf.set(parts.postBytes, off + 20 + headLen - parts.postBytes.length);
      this.respLen = (off + recLen + 3) & ~3;
      this.respCount += 1;
      this.afterQueue();
      return;
    }
    if (declared > 0 && declared <= 16 * 1024 * 1024) {
      this.queueResponse(idLo, idHi, status, head, new Uint8Array(declared), 0);
    } else if (declared > 16 * 1024 * 1024) {
      this.queueResponse(
        idLo, idHi, status,
        head ? `${head}\r\ncontent-length: ${declared}` : `content-length: ${declared}`,
        EMPTY_BODY, 0,
      );
    } else {
      this.queueResponse(idLo, idHi, status, head, EMPTY_BODY, 0);
    }
  }

  private sendResponseBody(
    idLo: number,
    idHi: number,
    res: Response,
    head: string,
    contentType: string,
    declared: number,
    streamMark: boolean,
    keepAlive = false,
    isHead = false,
    autoCtx: AutoObserveCtx | null = null,
  ): void {
    const ctLower = contentType.toLowerCase();
    const wantStream =
      res.body !== null &&
      (ctLower.includes("text/event-stream") ||
        streamMark ||
        declared > 1024 * 1024);
    const noBodyStatus =
      res.status === 204 || res.status === 304 || (res.status >= 100 && res.status < 200);
    if (res.body && (noBodyStatus || (isHead && wantStream))) {
      // HEAD / 204 / 304 / 1xx must not pump stream chunks: the
      // writer suppresses the body, so queued chunks would pile
      // up unconsumed and the generator would leak. Cancel the
      // stream; HEAD keeps the declared content-length head.
      void this.pumpStream(
        BigInt(idLo) + (BigInt(idHi) << 32n),
        res.body.getReader(),
        true,
      );
      if (noBodyStatus) {
        this.queueResponse(idLo, idHi, res.status, head, EMPTY_BODY, 0);
      } else {
        this.queueHeadOnly(idLo, idHi, res.status, head, declared, keepAlive);
      }
      return;
    }
    if (!res.body) {
      if (isHead && declared > 0) {
        this.queueHeadOnly(idLo, idHi, res.status, head, declared, keepAlive);
      } else {
        this.queueResponse(idLo, idHi, res.status, head, new Uint8Array(0), 0, autoCtx);
      }
      return;
    }
    if (!wantStream) {
      // Text bodies: res.text() + encodeInto the response buffer
      // beats arrayBuffer()+copy on Bun (measured ~1.75x).
      if (contentType !== this.lastCt) {
        this.lastCt = contentType;
        this.lastCtText =
          ctLower.startsWith("text/") ||
          ctLower.startsWith("application/json");
      }
      if (this.lastCtText) {
        const status = res.status;
        const textT0 = this.prof ? performance.now() : 0;
        // Bun.peek: string bodies (Response.json/text) are already
        // resolved — take the value synchronously, no promise +
        // microtask hop per response. Streamed bodies fall back.
        const peeked = (globalThis as any).Bun?.peek?.(res.text());
        if (typeof peeked === "string") {
          if (this.prof) this.prof.textWallMs += performance.now() - textT0;
          this.queueResponseText(idLo, idHi, status, head, peeked, keepAlive, isHead, autoCtx);
        } else {
          this.asyncPending++;
          void (peeked as Promise<string>).then(
            (text) => {
              this.asyncPending--;
              if (this.prof) this.prof.textWallMs += performance.now() - textT0;
              this.queueResponseText(idLo, idHi, status, head, text, keepAlive, isHead, autoCtx);
            },
            (err) => {
              this.asyncPending--;
              logError("[native-server:body]", err);
              this.queueResponse(idLo, idHi, 500, "content-type: text/plain", encoder.encode("server error"), 0);
            },
          );
        }
      } else {
        const status = res.status;
        const peeked = (globalThis as any).Bun?.peek?.(res.arrayBuffer());
        if (peeked instanceof ArrayBuffer) {
          this.queueResponseBytes(idLo, idHi, status, head, new Uint8Array(peeked), keepAlive, isHead, autoCtx);
        } else {
          this.asyncPending++;
          void (peeked as Promise<ArrayBuffer>).then(
            (ab) => {
              this.asyncPending--;
              this.queueResponseBytes(idLo, idHi, status, head, new Uint8Array(ab), keepAlive, isHead, autoCtx);
            },
            (err) => {
              this.asyncPending--;
              logError("[native-server:body]", err);
              this.queueResponse(idLo, idHi, 500, "content-type: text/plain", encoder.encode("server error"), 0);
            },
          );
        }
      }
      return;
    }
    this.queueResponse(idLo, idHi, res.status, head, new Uint8Array(0), 1);
    void this.pumpStream(BigInt(idLo) + (BigInt(idHi) << 32n), res.body.getReader());
  }

  private async pumpStream(
    id: bigint,
    reader: ReadableStreamDefaultReader<Uint8Array>,
    suppressBody = false,
    prefix: Uint8Array[] = [],
  ): Promise<void> {
    if (suppressBody) {
      // HEAD/no-body: cancel instead of pumping chunks the
      // writer will never consume.
      try { await reader.cancel(); } catch {}
      return;
    }
    // One chunk to Zig; false = terminal (client gone), stop.
    const sendValue = async (value: Uint8Array): Promise<boolean> => {
      // Split oversized chunks (Zig caps at 16MiB; a bigger
      // chunk would -4 forever) and stop on terminal rc
      // (-2 client gone / -3): reading an infinite generator
      // for a dead client leaks forever.
      for (let o = 0; o < value.length; o += 1048576) {
        const part = value.subarray(o, Math.min(value.length, o + 1048576));
        let rc = this.lib.yatta_server_chunk(this.handle, id, part, BigInt(part.length), 0);
        let wait = 1;
        while (this.running && rc === -4) {
          await new Promise((r) => setTimeout(r, wait));
          wait = Math.min(wait * 2, 50);
          rc = this.lib.yatta_server_chunk(this.handle, id, part, BigInt(part.length), 0);
        }
        if (rc !== 0) {
          try { await reader.cancel(); } catch {}
          return false;
        }
      }
      return true;
    };
    try {
      // Buffered prefix (inlineStreamCap overflow) first, then
      // the live reader, through the same chunk path.
      for (const chunk of prefix) {
        if (chunk.length > 0 && !(await sendValue(chunk))) return;
      }
      while (this.running) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.length > 0 && !(await sendValue(value))) return;
      }
    } catch {
      // Client gone or stream errored: end the body either way.
    } finally {
      const empty = new Uint8Array(0);
      while (
        this.running &&
        this.lib.yatta_server_chunk(this.handle, id, empty, 0n, 1) === -4
      ) {
        await new Promise((r) => setTimeout(r, 1));
      }
    }
  }

  private queueResponse(idLo: number, idHi: number, status: number, head: string, body: Uint8Array, flags: number, autoCtx: AutoObserveCtx | null = null): void {
    const headBytes = this.respHeadBytes(head);
    const recLen = 20 + headBytes.length + body.length;
    if (this.respLen + recLen + 3 > this.respBuf.length) {
      if (this.respCount > 0) this.flushResponses();
      if (4 + recLen + 3 > this.respBuf.length) {
        const grown = new Uint8Array((Math.max(this.respBuf.length * 2, 4 + recLen + 3) + 3) & ~3);
        grown.set(this.respBuf.subarray(0, this.respLen));
        this.respBuf = grown;
        this.resp32 = new Uint32Array(grown.buffer);
      }
    }
    const off = this.respLen;
    const r32 = this.resp32; const w = off >> 2;
    r32[w] = idLo; r32[w + 1] = idHi;
    r32[w + 2] = status | (flags << 16); r32[w + 3] = headBytes.length; r32[w + 4] = body.length;
    this.respBuf.set(headBytes, off + 20);
    this.respBuf.set(body, off + 20 + headBytes.length);
    this.respLen = (off + recLen + 3) & ~3;
    this.respCount += 1;
    this.afterQueue();
    // Stream-start records (flags 1) never carry a ctx: only
    // whole buffered bodies are promotion candidates.
    if (autoCtx && flags === 0) this.observeAuto(autoCtx, status, head, body);
  }

  private rawHeadCache = new Map<string, RawHeadParts>();
  private lastRaw: { status: number; head: string; text: string; keepAlive: boolean; bytes: Uint8Array; bodyOff: number } | null = null;
  // Candidate text seen once: only a repeat pays the slice copy
  // that populates lastRaw (varied bodies never slice).
  private lastRawCandidate = "";
  // Raw prebuilt responses bypass Zig head-building; TLS needs
  // the split head/body for encryption and cache routes store
  // head/body separately, so those lanes keep the classic path.
  private rawOk = false;
  private queueResponseText(idLo: number, idHi: number, status: number, head: string, text: string, keepAlive = false, isHead = false, autoCtx: AutoObserveCtx | null = null): void {
    if (this.rawOk && (status === 204 || status === 304 || (status >= 100 && status < 200))) {
      this.queueResponse(idLo, idHi, status, head, EMPTY_BODY, 0);
      return;
    }
    if (!this.rawOk) {
      const headBytes = this.respHeadBytes(head);
      const maxBody = text.length * 3;
      const recMax = 20 + headBytes.length + maxBody;
      if (this.respLen + recMax + 3 > this.respBuf.length) {
        if (this.respCount > 0) this.flushResponses();
        if (4 + recMax + 3 > this.respBuf.length) {
          const grown = new Uint8Array((Math.max(this.respBuf.length * 2, 4 + recMax + 3) + 3) & ~3);
          grown.set(this.respBuf.subarray(0, this.respLen));
          this.respBuf = grown;
          this.resp32 = new Uint32Array(grown.buffer);
        }
      }
      const off = this.respLen;
      const bodyOff = off + 20 + headBytes.length;
      const { written } = encoder.encodeInto(text, this.respBuf.subarray(bodyOff, bodyOff + maxBody));
      const r32 = this.resp32; const w = off >> 2;
      r32[w] = idLo; r32[w + 1] = idHi;
      r32[w + 2] = status; r32[w + 3] = headBytes.length; r32[w + 4] = written;
      this.respBuf.set(headBytes, off + 20);
      this.respLen = (bodyOff + written + 3) & ~3;
      this.respCount += 1;
      this.afterQueue();
      // Body bytes are already in respBuf: observe that slice
      // instead of re-encoding the text a second time, and skip
      // heads safe mode already rejected.
      if (autoCtx && status === 200 && text.length <= 65536 && !this.autoHeadRejected(autoCtx, head))
        this.observeAuto(autoCtx, status, head, this.respBuf.subarray(bodyOff, bodyOff + written));
      return;
    }
    // Repeated identical response (health/JSON fleets): copy the
    // cached raw bytes, skip encode + head build entirely.
    // Set-Cookie heads never enter or hit this cache.
    const cacheable = !hasSetCookieHead(head);
    const last = this.lastRaw;
    if (cacheable && !isHead && last && last.status === status && last.head === head && last.text === text && last.keepAlive === keepAlive) {
      const recMax2 = 20 + last.bytes.length;
      if (this.respLen + recMax2 + 3 > this.respBuf.length) {
        if (this.respCount > 0) this.flushResponses();
        if (4 + recMax2 + 3 > this.respBuf.length) {
          const grown = new Uint8Array((Math.max(this.respBuf.length * 2, 4 + recMax2 + 3) + 3) & ~3);
          grown.set(this.respBuf.subarray(0, this.respLen));
          this.respBuf = grown;
          this.resp32 = new Uint32Array(grown.buffer);
        }
      }
      const off2 = this.respLen;
      const r32 = this.resp32; const w = off2 >> 2;
      r32[w] = idLo; r32[w + 1] = idHi;
      r32[w + 2] = status | (16 << 16); r32[w + 3] = 0; r32[w + 4] = last.bytes.length;
      this.respBuf.set(last.bytes, off2 + 20);
      this.respLen = (off2 + 20 + last.bytes.length + 3) & ~3;
      this.respCount += 1;
      this.afterQueue();
      if (autoCtx && status === 200 && text.length <= 65536 && !this.autoHeadRejected(autoCtx, head))
        this.observeAuto(
          autoCtx, status, head,
          this.respBuf.subarray(off2 + 20 + last.bodyOff, off2 + 20 + last.bytes.length),
        );
      return;
    }
    // Prebuild the full HTTP response (head+body contiguous) so
    // Zig does one write with no head build / writev. The head
    // length is known up to the digit count of the encoded body
    // length; ASCII text encodes 1:1, so guessing written =
    // text.length places the body exactly and the head fills in
    // with no memmove. Non-ASCII crossing a digit boundary
    // shifts the body by the digit difference only.
    const parts = this.rawHeadParts(status, head, keepAlive);
    const digits = (v: number) => v < 10 ? 1 : v < 100 ? 2 : v < 1000 ? 3 : v < 10000 ? 4 : v < 100000 ? 5 : v < 1000000 ? 6 : 7;
    // Byte lengths, not UTF-16 .length: a non-ASCII header value
    // encodes longer than it counts, and sizing the head by
    // .length truncated the trailing CRLFCRLF into the body.
    const guessHeadLen = parts.preBytes.length + digits(text.length) + parts.postBytes.length;
    const maxBody = text.length * 3;
    const recMax = 20 + guessHeadLen + 8 + maxBody;
    if (this.respLen + recMax + 3 > this.respBuf.length) {
      if (this.respCount > 0) this.flushResponses();
      if (4 + recMax + 3 > this.respBuf.length) {
        const grown = new Uint8Array((Math.max(this.respBuf.length * 2, 4 + recMax + 3) + 3) & ~3);
        grown.set(this.respBuf.subarray(0, this.respLen));
        this.respBuf = grown;
        this.resp32 = new Uint32Array(grown.buffer);
      }
    }
    const off = this.respLen;
    let bodyOff = off + 20 + guessHeadLen;
    const { written } = encoder.encodeInto(
      text,
      this.respBuf.subarray(bodyOff, bodyOff + maxBody),
    );
    const headLen = parts.preBytes.length + digits(written) + parts.postBytes.length;
    if (headLen !== guessHeadLen) {
      const newBodyOff = off + 20 + headLen;
      this.respBuf.copyWithin(newBodyOff, bodyOff, bodyOff + written);
      bodyOff = newBodyOff;
    }
    this.respBuf.set(parts.preBytes, off + 20);
    encoder.encodeInto(String(written), this.respBuf.subarray(off + 20 + parts.preBytes.length, bodyOff));
    this.respBuf.set(parts.postBytes, bodyOff - parts.postBytes.length);
    const r32 = this.resp32; const w = off >> 2;
    r32[w] = idLo; r32[w + 1] = idHi;
    r32[w + 2] = status | (16 << 16); r32[w + 3] = 0;
    // HEAD: content-length carries written, wire carries head only.
    r32[w + 4] = headLen + (isHead ? 0 : written);
    this.respLen = (bodyOff + (isHead ? 0 : written) + 3) & ~3;
    if (cacheable && !isHead && text === this.lastRawCandidate) {
      this.lastRaw = {
        status, head, text, keepAlive,
        bytes: this.respBuf.slice(off + 20, bodyOff + written),
        bodyOff: bodyOff - (off + 20),
      };
    } else if (cacheable && !isHead) {
      this.lastRawCandidate = text;
    }
    this.respCount += 1;
    this.afterQueue();
    if (autoCtx && status === 200 && text.length <= 65536 && !this.autoHeadRejected(autoCtx, head))
      this.observeAuto(autoCtx, status, head, this.respBuf.subarray(bodyOff, bodyOff + written));
  }

  // -- autoFastRoutes --
  /** Promotable request shape only: exact GET path, no query,
   *  no credential headers, not already an explicit/promoted
   *  fast route, and no pattern-shaped segment (a promoted
   *  "/users/:id" key would match other paths in Zig). */
  private autoObserveCtx(
    method: string,
    target: string,
    isUpgrade: boolean,
    headers: Record<string, string>,
  ): AutoObserveCtx | null {
    if (!this.autoCfg || method !== "GET" || isUpgrade) return null;
    if (
      headers["authorization"] !== undefined ||
      headers["cookie"] !== undefined ||
      headers["proxy-authorization"] !== undefined ||
      headers["x-api-key"] !== undefined
    )
      return null;
    const cached = this.autoCtxCache.get(target);
    if (cached !== undefined) {
      // Promoted since caching: stop observing.
      if (cached && this.autoPromoted.has(cached.key)) return null;
      return cached;
    }
    let ctx: AutoObserveCtx | null = null;
    if (
      target.startsWith("/") &&
      !target.includes("?") &&
      !target.includes("#") &&
      !/[\s\u0000-\u001f\u007f]/.test(target)
    ) {
      const key = `GET ${target}`;
      if (!this.opts.fastRoutes?.[key] && !this.autoPromoted.has(key)) {
        ctx = { key };
        for (const seg of target.split("/"))
          if (seg.startsWith(":") || seg === "*") { ctx = null; break; }
      }
    }
    if (this.autoCtxCache.size >= 4096) this.autoCtxCache.clear();
    this.autoCtxCache.set(target, ctx);
    return ctx;
  }

  /** Count identical buffered 200s; on the Nth, promote the
   *  exact route into the Zig table (merged with explicit
   *  fastRoutes) for ttlMs. Called synchronously from the
   *  queue choke points after the response is queued, so the
   *  promoting response itself is never delayed or altered. */
  /** Safe-mode negative cache probe for queue choke points:
   *  lets callers skip observeAuto (and any body encode for it)
   *  when this exact head was already rejected for the route. */
  private autoHeadRejected(ctx: AutoObserveCtx, head: string): boolean {
    return !!this.autoCfg?.safe && this.autoRejected.get(ctx.key) === head;
  }

  private observeAuto(ctx: AutoObserveCtx, status: number, head: string, body: Uint8Array): void {
    const cfg = this.autoCfg;
    if (!cfg || this.autoInstalling || !this.running || this.stopping) return;
    if (status !== 200 || body.length > 65536 || head.length > 8192) return;
    // Negative cache: same route + same head already rejected
    // by safe mode — skip all scanning.
    if (this.autoHeadRejected(ctx, head)) return;
    const reject = (): void => {
      if (!cfg.safe) return;
      if (this.autoRejected.size >= 4096) this.autoRejected.clear();
      this.autoRejected.set(ctx.key, head);
    };
    const lower = head.toLowerCase();
    // Exact Cache-Control tokens, not substrings: "x-public"
    // never declared anything, and "private" inside another
    // directive's value is not a directive.
    const cc = parseCacheControl(cacheControlFromHead(head));
    if (
      lower.includes("set-cookie:") ||
      /(?:^|\r\n)content-type:[^\r\n]*text\/event-stream/.test(lower) ||
      cc.has("private") || cc.has("no-store") || cc.has("no-cache") ||
      /(?:^|\r\n)vary:/.test(lower)
    ) {
      reject();
      return;
    }
    // Safe default: the handler must have declared the response
    // cacheable. Promotion TTL never exceeds the declared
    // max-age/s-maxage (capped at cfg.ttlMs).
    let ttlMs = cfg.ttlMs;
    if (cfg.safe) {
      // An explicit zero/invalid freshness lifetime is a
      // declaration too — "public, max-age=0" must not promote
      // for the default 60s, and neither may s-maxage=0 (this
      // cache is shared). must-revalidate/proxy-revalidate
      // forbid serving without revalidation once stale; a
      // promoted route cannot revalidate, so never promote.
      const ages: number[] = [];
      for (const name of ["max-age", "s-maxage"] as const) {
        const raw = cc.get(name);
        if (raw === undefined) continue;
        if (!/^\d+$/.test(raw) || Number(raw) <= 0) {
          reject();
          return;
        }
        ages.push(Number(raw));
      }
      if (cc.has("must-revalidate") || cc.has("proxy-revalidate")) {
        reject();
        return;
      }
      // s-maxage governs shared caches when both are present.
      const declaredSec = cc.has("s-maxage")
        ? Number(cc.get("s-maxage"))
        : ages.length > 0
          ? ages[0]!
          : 0;
      if (!cc.has("public") && declaredSec <= 0) {
        reject();
        return;
      }
      if (declaredSec > 0) ttlMs = Math.min(ttlMs, declaredSec * 1000);
      if (ttlMs <= 0) return;
    }
    if (this.autoPromoted.has(ctx.key)) return;
    const hash = createHash("sha256")
      .update(`${status}\0${head}\0`)
      .update(body)
      .digest("hex");
    const prev = this.autoCandidates.get(ctx.key);
    const count = prev && prev.hash === hash ? prev.count + 1 : 1;
    this.autoCandidates.delete(ctx.key); // refresh LRU position
    this.autoCandidates.set(ctx.key, { hash, count });
    const candCap = Math.min(4096, Math.max(64, cfg.maxRoutes * 8));
    while (this.autoCandidates.size > candCap) {
      const oldest = this.autoCandidates.keys().next().value;
      if (oldest === undefined) break;
      this.autoCandidates.delete(oldest);
    }
    if (count < cfg.after) return;
    if (this.autoPromoted.size >= cfg.maxRoutes) return; // candidate stays; a later hit promotes after an expiry
    const bytes = head.length + body.length;
    if (this.autoPromotedBytes + bytes > 16 * 1024 * 1024) return;
    const headers: Record<string, string> = {};
    for (const line of head.split("\r\n")) {
      const i = line.indexOf(":");
      if (i <= 0) continue;
      const name = line.slice(0, i).trim().toLowerCase();
      const value = line.slice(i + 1).trim();
      headers[name] = headers[name] ? `${headers[name]}, ${value}` : value;
    }
    const timer = setTimeout(() => this.expireAuto(ctx.key), ttlMs);
    (timer as any).unref?.();
    this.autoPromoted.set(ctx.key, {
      route: { status, headers, body: body.slice() },
      bytes,
      timer,
    });
    this.autoPromotedBytes += bytes;
    this.autoCandidates.delete(ctx.key);
    // Table reinstall is an FFI call into Zig mid-dispatch:
    // unread bodies must not still view conn/poll memory.
    if (this.dispatchBodies.length > 0) this.snapshotDispatchBodies();
    if (!this.reinstallAuto()) {
      // Table unchanged in Zig: roll back and require a fresh
      // run of identical responses before retrying.
      clearTimeout(timer);
      this.autoPromoted.delete(ctx.key);
      this.autoPromotedBytes -= bytes;
      this.autoCandidates.set(ctx.key, { hash, count: 0 });
    }
  }

  private expireAuto(key: string): void {
    const entry = this.autoPromoted.get(key);
    if (!entry) return;
    this.autoPromoted.delete(key);
    this.autoPromotedBytes -= entry.bytes;
    this.autoCandidates.delete(key); // re-promotion needs a fresh N
    if (!this.running || this.stopping) return;
    if (!this.reinstallAuto()) {
      // Zig still holds the promoted route; keep the entry and
      // retry the expiry reinstall shortly instead of claiming
      // the route expired while it is still served from Zig.
      const timer = setTimeout(() => this.expireAuto(key), 1000);
      (timer as any).unref?.();
      entry.timer = timer;
      this.autoPromoted.set(key, entry);
      this.autoPromotedBytes += entry.bytes;
    }
  }

  /** Reinstall explicit fastRoutes + currently promoted routes.
   *  Reentrancy-guarded; failure leaves the Zig table as it was. */
  private reinstallAuto(): boolean {
    if (this.autoInstalling) return false;
    this.autoInstalling = true;
    try {
      const merged: Record<string, FastRouteResponse> = { ...(this.opts.fastRoutes ?? {}) };
      for (const [key, entry] of this.autoPromoted) merged[key] = entry.route;
      installFastRoutes(this.lib, this.handle, merged);
      return true;
    } catch (err) {
      logError("[native-server:auto-fast-routes]", err);
      return false;
    } finally {
      this.autoInstalling = false;
    }
  }

  // Queue-side flush discipline: inside dispatch the batch loop
  // flushes (mid-batch every flushEvery); outside dispatch (async
  // handler completions, e.g. echo) flush synchronously once
  // flushEvery responses accumulate instead of waiting for the
  // whole microtask drain — bounds respBuf growth and tail
  // latency, clients recycle connections sooner.
  private afterQueue(): void {
    if (this.inDispatch) return;
    // Async cap stays even when mid-batch flush is off (the
    // default): completions flush every 32 instead of waiting
    // for the whole microtask drain.
    const cap = this.flushEvery > 0 ? this.flushEvery : 32;
    if (this.respCount >= cap) {
      this.flushResponses();
      return;
    }
    if (!this.flushScheduled) {
      this.flushScheduled = true;
      queueMicrotask(() => this.flushResponses());
    }
  }

  /** Copy unread request bodies out of dispatch-owned memory.
   *  Serialized bodies view the poll buffer (overwritten by the
   *  next poll); pointer-dispatch bodies view conn.rbuf in Zig,
   *  which a mid-batch flushResponses() synchronously resumes —
   *  the single-thread loop then processes the next request on
   *  that conn (or destroys it) and overwrites/frees the bytes
   *  an async handler has not read yet. Snapshot BEFORE any
   *  flush, not just in dispatch's finally. */
  private snapshotDispatchBodies(): void {
    for (const r of this.dispatchBodies) {
      if (!r.bodyUsed) r._body = r._body.slice();
    }
    this.dispatchBodies.length = 0;
  }

  private respLenBig = 0n;
  private respLenBigFor = -1;
  private flushResponses(): void {
    this.flushScheduled = false;
    if (this.dispatchBodies.length > 0) this.snapshotDispatchBodies();
    if (!this.running) {
      // Stale worker flush after stop must not answer a new
      // server that reused the registry slot (handles are also
      // generation-tagged in Zig; this is defense in depth).
      this.respLen = 4;
      this.respCount = 0;
      return;
    }
    if (this.respCount === 0) return;
    this.resp32[0] = this.respCount;
    const ft0 = this.prof ? performance.now() : 0;
    if (this.respLenBigFor !== this.respLen) {
      this.respLenBigFor = this.respLen;
      this.respLenBig = BigInt(this.respLen);
    }
    this.lib.yatta_server_respond(this.handle, this.respBuf, this.respLenBig);
    if (this.prof) this.prof.flushMs += performance.now() - ft0;
    this.respLen = 4;
    this.respCount = 0;
  }

}

class NativeWebSocketImpl implements NativeWebSocket {
  readyState = 1;
  private subs = new Set<string>();
  constructor(
    private server: NativeServerImpl,
    private id: bigint,
    public data: any,
    readonly remoteAddress: string,
  ) {}
  markClosed(): void {
    this.readyState = 3;
    for (const topic of this.subs) this.server.topicLeave(topic, this);
    this.subs.clear();
  }
  send(data: string | ArrayBufferView | ArrayBuffer): number {
    if (typeof data === "string") return this.sendText(data);
    return this.sendBinary(data as ArrayBufferView);
  }
  sendText(data: string): number {
    return this.sendEncoded(1, encoder.encode(data));
  }
  sendBinary(data: ArrayBufferView | ArrayBuffer): number {
    const bytes = ArrayBuffer.isView(data)
      ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
      : new Uint8Array(data);
    return this.sendEncoded(2, bytes);
  }
  /** Pre-encoded frame (publish fan-out encodes once). */
  sendEncoded(opcode: number, bytes: Uint8Array): number {
    if (this.readyState !== 1) return 0;
    return this.server.wsSend(this.id, opcode, bytes);
  }
  publish(topic: string, data: string | ArrayBufferView | ArrayBuffer): number {
    return this.server.topicPublish(topic, data, this);
  }
  subscribe(topic: string): void {
    if (this.readyState === 3) return; // closed: would leak in topics
    this.subs.add(topic);
    this.server.topicJoin(topic, this);
  }
  unsubscribe(topic: string): void {
    this.subs.delete(topic);
    this.server.topicLeave(topic, this);
  }
  isSubscribed(topic: string): boolean {
    return this.subs.has(topic);
  }
  close(code = 1000, reason = ""): void {
    if (this.readyState !== 1) return;
    // RFC 6455: 1000-1014 (except reserved 1004/1005/1006) and
    // the 3000-4999 application range are sendable; anything
    // else is a programming error, not a frame to emit.
    const sendable =
      (code >= 1000 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006) ||
      (code >= 3000 && code <= 4999);
    if (!sendable) throw new RangeError(`invalid WebSocket close code ${code}`);
    this.readyState = 2;
    this.server.wsClose(this.id, code, reason);
  }
  ping(data: string | Buffer = ""): void {
    this.controlFrame(9, data);
  }
  pong(data: string | Buffer = ""): void {
    this.controlFrame(10, data);
  }
  private controlFrame(opcode: number, data: string | Buffer): void {
    if (this.readyState !== 1) return;
    const bytes = typeof data === "string"
      ? encoder.encode(data)
      : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    // Control frames cap at 125 payload bytes (RFC 6455 5.5).
    if (bytes.length > 125)
      throw new RangeError(`WebSocket control frame payload exceeds 125 bytes (${bytes.length})`);
    this.server.wsSend(this.id, opcode, bytes);
  }
}


// -- fast-route validation + jsonShape --

const VALIDATE_SOURCES = ["params", "query", "headers", "body"] as const;
type ValidateSource = (typeof VALIDATE_SOURCES)[number];

interface ValidationIssue {
  source: string;
  name: string;
  message: string;
}

const FIELD_TYPES: readonly string[] = ["string", "number", "integer", "boolean", "uuid"];
const NUMBER_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const INTEGER_RE = /^[+-]?\d+$/;
const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/** Canonical typed rendering for {{number:...}} etc: the parsed
 *  value in canonical form, or "null" when missing/invalid, so
 *  the surrounding JSON stays valid either way. */
function canonicalTyped(
  kind: "string" | "number" | "integer" | "boolean" | "uuid",
  value: string,
): string {
  // Strict, no trimming: " 1 " is not a number/integer/uuid/
  // boolean on either lane (headers arrive OWS-trimmed already;
  // query/params values are raw). String renders as-is.
  if (kind === "string") return value;
  if (kind === "uuid") return UUID_RE.test(value) ? value.toLowerCase() : "null";
  if (kind === "number")
    return NUMBER_RE.test(value) && Number.isFinite(Number(value))
      ? String(Number(value) === 0 ? 0 : Number(value))
      : "null";
  if (kind === "integer") {
    if (!INTEGER_RE.test(value)) return "null";
    try {
      return BigInt(value).toString();
    } catch {
      return "null";
    }
  }
  const lower = value.toLowerCase();
  if (lower === "true" || lower === "1") return "true";
  if (lower === "false" || lower === "0") return "false";
  return "null";
}

/** One field value across sources, mirroring the Zig FieldVal:
 *  params/query/headers are raw strings; body carries its JSON
 *  kind so type checks stay strict there (a JSON number does
 *  not satisfy string, a JSON string does not satisfy number). */
interface FieldVal {
  present: boolean;
  raw?: string; // string form (body: JSON string only)
  bodyKind?: "string" | "number" | "boolean";
  num?: number;
  bool?: boolean;
  invalid?: boolean; // body object/array where a primitive is required
}

function bodyFieldVal(v: unknown): FieldVal {
  if (v === undefined || v === null) return { present: false };
  if (typeof v === "string") return { present: true, raw: v, bodyKind: "string" };
  if (typeof v === "boolean") return { present: true, bodyKind: "boolean", bool: v };
  if (typeof v === "number") return { present: true, bodyKind: "number", num: v };
  return { present: true, invalid: true, bodyKind: "string" };
}

/** Canonical form of a present field under a type, or null when
 *  the value does not satisfy the type. Body numbers keep JS
 *  number semantics: 1.0/1e2 are integers (JSON.parse already
 *  folded them), 1.5 is not — same verdict as the Zig lane. */
function typedFieldValue(type: FastRouteFieldType, fv: FieldVal): string | null {
  if (!fv.present || fv.invalid) return null;
  if (type === "string" || type === "uuid") {
    if (fv.bodyKind !== undefined && fv.bodyKind !== "string") return null;
    if (fv.raw === undefined) return null;
    const canon = canonicalTyped(type, fv.raw);
    return canon === "null" && type === "uuid" ? null : canon;
  }
  if (type === "boolean") {
    if (fv.bodyKind !== undefined) {
      if (fv.bodyKind !== "boolean") return null;
      return fv.bool ? "true" : "false";
    }
    const canon = canonicalTyped("boolean", fv.raw ?? "");
    return canon === "null" ? null : canon;
  }
  if (type === "number") {
    if (fv.bodyKind !== undefined) {
      if (fv.bodyKind !== "number" || !Number.isFinite(fv.num)) return null;
      return String(fv.num === 0 ? 0 : fv.num);
    }
    const canon = canonicalTyped("number", fv.raw ?? "");
    return canon === "null" ? null : canon;
  }
  // integer
  if (fv.bodyKind !== undefined) {
    if (fv.bodyKind !== "number" || !Number.isInteger(fv.num)) return null;
    return String(fv.num === 0 ? 0 : fv.num);
  }
  const canon = canonicalTyped("integer", fv.raw ?? "");
  return canon === "null" ? null : canon;
}

/** Validate spec lines for the Zig table payload:
 *  `source.name|type|required|min|max|enumCsv`, one per field,
 *  sources in params/query/headers/body order, plus one extra
 *  `rate.limit|capacity|refillPerSec|keySource` line when the
 *  route has a rateLimit (keySource "ip" or a lowercased header
 *  name). Throws on a rule that cannot be encoded unambiguously
 *  (bad name/type, min>max, separator characters in enum
 *  values, bad rateLimit options) instead of installing a spec
 *  Zig would misread. */
function validateSpecLines(r: FastRouteResponse): string[] {
  const lines: string[] = [];
  for (const source of VALIDATE_SOURCES) {
    const fields = r.validate?.[source];
    if (!fields) continue;
    for (const [rawName, rule] of Object.entries(fields)) {
      const name = source === "headers" ? rawName.toLowerCase() : rawName;
      const nameOk =
        source === "headers"
          ? /^[A-Za-z0-9-]+$/.test(name)
          : /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(name);
      if (!nameOk) throw new Error(`validate: invalid ${source} field name "${rawName}"`);
      const type = rule.type ?? "string";
      if (!FIELD_TYPES.includes(type))
        throw new Error(`validate: invalid type "${type}" for ${source}.${name}`);
      for (const bound of [rule.min, rule.max])
        if (bound !== undefined && !Number.isFinite(bound))
          throw new Error(`validate: min/max must be finite for ${source}.${name}`);
      if (rule.min !== undefined && rule.max !== undefined && rule.min > rule.max)
        throw new Error(`validate: min > max for ${source}.${name}`);
      const enumValues = rule.enum ?? [];
      for (const v of enumValues)
        if (v === "" || /[|,\r\n\0]/.test(v))
          throw new Error(`validate: invalid enum value for ${source}.${name}`);
      lines.push(
        `${source}.${name}|${type}|${rule.required ? 1 : 0}|${rule.min ?? ""}|${rule.max ?? ""}|${enumValues.join(",")}`,
      );
    }
  }
  if (r.rateLimit) lines.push(rateLimitSpecLine(r.rateLimit));
  return lines;
}

/** `rate.limit|capacity|refillPerSec|keySource` spec line;
 *  throws on options a token bucket cannot honor (capacity
 *  below one token would 429 forever). Also the startup check
 *  for the Bun fallback, which reads the options directly. */
function rateLimitSpecLine(rl: FastRouteRateLimit): string {
  if (!Number.isFinite(rl.capacity) || rl.capacity < 1)
    throw new Error(`rateLimit: capacity must be finite and >= 1, got ${rl.capacity}`);
  if (!Number.isFinite(rl.refillPerSec) || rl.refillPerSec < 0)
    throw new Error(`rateLimit: refillPerSec must be finite and >= 0, got ${rl.refillPerSec}`);
  const keySource = (rl.key ?? "ip").toLowerCase();
  if (!/^[a-z0-9-]+$/.test(keySource))
    throw new Error(`rateLimit: key must be "ip" or a header name, got "${rl.key}"`);
  return `rate.limit|${rl.capacity}|${rl.refillPerSec}|${keySource}`;
}

function checkField(
  source: ValidateSource,
  name: string,
  fv: FieldVal,
  rule: FastRouteFieldRule,
  issues: ValidationIssue[],
): void {
  const label = `${source}.${name}`;
  if (!fv.present) {
    if (rule.required) issues.push({ source, name, message: `${label} is required` });
    return;
  }
  const type = rule.type ?? "string";
  const canonical = typedFieldValue(type, fv);
  if (canonical === null) {
    issues.push({
      source,
      name,
      message:
        type === "string"
          ? `${label} must be a string`
          : type === "uuid"
            ? `${label} must be a uuid`
            : `${label} must be ${type === "number" ? "a number" : type === "integer" ? "an integer" : "a boolean"}`,
    });
    return;
  }
  // Bounds: numeric for number/integer (exact BigInt compare
  // for raw integer strings, f64 would round past 2^53),
  // UTF-8 byte length for string/uuid, none for boolean.
  let inBounds = true;
  if (type === "number") {
    const n = fv.bodyKind !== undefined ? fv.num! : Number(fv.raw);
    if (rule.min !== undefined && n < rule.min) inBounds = false;
    if (rule.max !== undefined && n > rule.max) inBounds = false;
    if (!inBounds)
      issues.push({
        source, name,
        message: `${label} must be ${rule.min !== undefined && n < rule.min ? `>= ${rule.min}` : `<= ${rule.max}`}`,
      });
  } else if (type === "integer") {
    if (fv.bodyKind !== undefined) {
      const n = fv.num!;
      if (rule.min !== undefined && n < rule.min) inBounds = false;
      if (rule.max !== undefined && n > rule.max) inBounds = false;
    } else {
      const n = BigInt(fv.raw!);
      const bound = (v: number): bigint | null =>
        Number.isInteger(v) ? BigInt(v) : null;
      const lo = rule.min !== undefined ? bound(rule.min) : null;
      const hi = rule.max !== undefined ? bound(rule.max) : null;
      if (lo !== null && n < lo) inBounds = false;
      else if (rule.min !== undefined && lo === null && Number(n) < rule.min) inBounds = false;
      if (hi !== null && n > hi) inBounds = false;
      else if (rule.max !== undefined && hi === null && Number(n) > rule.max) inBounds = false;
    }
    if (!inBounds) {
      const n = fv.bodyKind !== undefined ? fv.num! : Number(BigInt(fv.raw!));
      issues.push({
        source, name,
        message: `${label} must be ${rule.min !== undefined && n < rule.min ? `>= ${rule.min}` : `<= ${rule.max}`}`,
      });
    }
  } else if (type === "string" || type === "uuid") {
    const len = encoder.encode(fv.raw!).length;
    if (rule.min !== undefined && len < rule.min) {
      inBounds = false;
      issues.push({
        source, name,
        message: `${label} must be at least ${rule.min} characters`,
      });
    } else if (rule.max !== undefined && len > rule.max) {
      inBounds = false;
      issues.push({
        source, name,
        message: `${label} must be at most ${rule.max} characters`,
      });
    }
  }
  if (!inBounds) return;
  // Enum compares the canonical form or the raw form (uuid
  // case-insensitively): 1.50 matches "1.5", boolean 1 matches
  // "true", +007 matches "7". Tokens trim like the Zig spec
  // encoding (comma-joined, space/tab-trimmed) does.
  if (rule.enum && rule.enum.length > 0) {
    const hit = rule.enum.some((token) => {
      const t = token.trim();
      return type === "uuid"
        ? t.toLowerCase() === canonical ||
            (fv.raw !== undefined && t.toLowerCase() === fv.raw.toLowerCase())
        : t === canonical || (fv.raw !== undefined && t === fv.raw);
    });
    if (!hit)
      issues.push({
        source, name,
        message: `${label} must be one of ${rule.enum.join(", ")}`,
      });
  }
}

/** JS-side validation (Bun fallback; Zig enforces the same spec
 *  on the native lane). `body` rules read a JSON object body. */
function validateFastRouteRequest(
  r: FastRouteResponse,
  req: Request,
  url: URL,
  params: Record<string, string>,
  bodyText: string,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!r.validate) return issues;
  for (const source of VALIDATE_SOURCES) {
    const fields = r.validate[source];
    if (!fields || Object.keys(fields).length === 0) continue;
    if (source === "body") {
      let obj: Record<string, unknown> = {};
      if (bodyText.trim() !== "") {
        try {
          const parsed: unknown = JSON.parse(bodyText);
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
            throw new Error("not an object");
          obj = parsed as Record<string, unknown>;
        } catch {
          issues.push({ source, name: "", message: "body must be a JSON object" });
          continue;
        }
      }
      for (const [name, rule] of Object.entries(fields))
        checkField(source, name, bodyFieldVal(obj[name]), rule, issues);
      continue;
    }
    for (const [name, rule] of Object.entries(fields)) {
      const raw =
        source === "params"
          ? params[name]
          : source === "query"
            ? (url.searchParams.get(name) ?? undefined)
            : (req.headers.get(name) ?? undefined);
      checkField(
        source,
        name,
        raw === undefined ? { present: false } : { present: true, raw },
        rule,
        issues,
      );
    }
  }
  return issues;
}

// jsonShape compilation: shape -> template string. Compiled once
// per route object (routes are install-time config).
const jsonShapeCache = new WeakMap<FastRouteResponse, string>();

function effectiveTemplate(r: FastRouteResponse): string | undefined {
  if (r.jsonShape === undefined) return r.template;
  let tpl = jsonShapeCache.get(r);
  if (tpl === undefined) {
    tpl = compileJsonShape(r.jsonShape, new Set(), 0);
    jsonShapeCache.set(r, tpl);
  }
  return tpl;
}

const SHAPE_PLACEHOLDER_RE =
  /\{\{\s*([\w.*-]+)(?::(string|number|integer|boolean|uuid|json))?\s*\}\}/g;

function checkShapeExpr(expr: string): void {
  if (expr === "body" || expr === "method" || expr === "path") return;
  const m = /^(?:params|query|headers|body)\.([\w.*-]+)$/.exec(expr);
  if (!m) throw new Error(`jsonShape: unknown placeholder {{${expr}}}`);
}

/** One shape string -> template fragment. A whole-string typed
 *  placeholder renders unquoted; a whole-string plain one (and
 *  every embedded one) renders as JSON-escaped string content;
 *  {{body}} / :json embeds raw. Keys force string rendering. */
function compileJsonShapeString(s: string, forceString = false): string {
  const matches = [...s.matchAll(SHAPE_PLACEHOLDER_RE)];
  const literal = s.replace(SHAPE_PLACEHOLDER_RE, "");
  if (literal.includes("{{") || literal.includes("}}"))
    throw new Error(`jsonShape: malformed placeholder in "${s}"`);
  for (const m of matches) checkShapeExpr(m[1]!);
  if (!forceString && matches.length === 1 && matches[0]![0] === s) {
    const expr = matches[0]![1]!;
    const type = matches[0]![2];
    if (type === "number" || type === "integer" || type === "boolean")
      return `{{${type}:${expr}}}`;
    if (type === "json" || (expr === "body" && type === undefined)) return `{{${expr}}}`;
    return `"{{json:${expr}}}"`;
  }
  let out = '"';
  let last = 0;
  for (const m of matches) {
    out += JSON.stringify(s.slice(last, m.index)).slice(1, -1);
    out += `{{json:${m[1]!}}}`;
    last = m.index + m[0].length;
  }
  out += JSON.stringify(s.slice(last)).slice(1, -1);
  return out + '"';
}

function compileJsonShape(value: unknown, seen: Set<object>, depth: number): string {
  if (depth > 64) throw new Error("jsonShape: nested too deep");
  if (typeof value === "string") return compileJsonShapeString(value);
  if (value === null || typeof value === "boolean") return String(value);
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "null";
  if (typeof value !== "object")
    throw new TypeError(`jsonShape: unsupported value of type ${typeof value}`);
  const proto = Object.getPrototypeOf(value);
  const isPlain = Array.isArray(value) || proto === Object.prototype || proto === null;
  if (!isPlain) {
    // Date/Map/typed arrays etc: their JSON form is a literal.
    const json = JSON.stringify(value);
    if (json === undefined) throw new TypeError("jsonShape: unsupported value");
    return json;
  }
  if (seen.has(value)) throw new TypeError("jsonShape: circular structure");
  seen.add(value);
  try {
    if (Array.isArray(value))
      return `[${value
        .map((item) =>
          item === undefined || typeof item === "function" || typeof item === "symbol"
            ? "null"
            : compileJsonShape(item, seen, depth + 1),
        )
        .join(",")}]`;
    const parts: string[] = [];
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (item === undefined || typeof item === "function" || typeof item === "symbol")
        continue;
      parts.push(
        `${compileJsonShapeString(key, true)}:${compileJsonShape(item, seen, depth + 1)}`,
      );
    }
    return `{${parts.join(",")}}`;
  } finally {
    seen.delete(value);
  }
}

function normalizeAutoFastRoutes(
  v: NativeServeOptions["autoFastRoutes"],
): { after: number; ttlMs: number; maxRoutes: number; safe: boolean } | null {
  if (v === false) return null;
  const safe = v === undefined || v === "safe";
  const o = v === true || safe ? {} : v;
  const clamp = (n: number | undefined, dflt: number, lo: number, hi: number) =>
    n === undefined || !Number.isFinite(n)
      ? dflt
      : Math.min(hi, Math.max(lo, Math.floor(n)));
  const maxRoutes = clamp(o.maxRoutes, 128, 0, 4096);
  if (maxRoutes === 0) return null;
  return {
    after: clamp(o.after, 3, 1, 1000),
    ttlMs: clamp(o.ttlMs, 60_000, 1, 2_147_483_647),
    maxRoutes,
    safe,
  };
}

function fastRouteParts(r: FastRouteResponse): { status: number; head: string; body: Uint8Array } {
  const headers = { ...(r.headers ?? {}) };
  let body: Uint8Array;
  const tpl = effectiveTemplate(r);
  if (tpl !== undefined) {
    body = encoder.encode(tpl);
    if (!Object.keys(headers).some((k) => k.toLowerCase() === "content-type"))
      headers["content-type"] =
        r.jsonShape !== undefined || tpl.trimStart().startsWith("{")
          ? "application/json"
          : "text/plain; charset=utf-8";
  } else if (r.json !== undefined) {
    body = encoder.encode(JSON.stringify(r.json));
    if (!Object.keys(headers).some((k) => k.toLowerCase() === "content-type"))
      headers["content-type"] = "application/json";
  } else if (typeof r.body === "string") body = encoder.encode(r.body);
  else body = r.body ?? new Uint8Array(0);
  const head = Object.entries(headers)
    .filter(([k]) => !["content-length", "transfer-encoding", "connection"].includes(k.toLowerCase()))
    .map(([k, v]) => `${k}: ${v}`)
    .join("\r\n");
  return { status: r.status ?? 200, head, body };
}

function installFastRoutes(
  lib: NonNullable<ReturnType<typeof zigServerSymbols>>,
  handle: bigint,
  routes: Record<string, FastRouteResponse>,
): void {
  const entries = Object.entries(routes).map(([key, r]) => {
    // Flag 8 payload carries validate lines and/or the
    // rate.limit line; either one sets it.
    const spec = validateSpecLines(r);
    const varyNames = (r.cache?.varyHeaders ?? []).join(",");
    return {
      key: encoder.encode(key),
      flags:
        (r.echo === true ? 1 : 0) |
        (effectiveTemplate(r) !== undefined ? 2 : 0) |
        (r.cache ? 4 : 0) |
        (spec.length > 0 ? 8 : 0),
      ttlMs: Math.min(0xffffffff, Math.max(0, Math.floor(r.cache?.ttlMs ?? 0) || 0)),
      // Validate/rate spec rides after the vary names, NUL-separated:
      // "vary1,vary2\0source.name|type|required|min|max|enumCsv\nrate.limit|capacity|refillPerSec|keySource"
      vary: encoder.encode(spec.length > 0 ? `${varyNames}\0${spec.join("\n")}` : varyNames),
      ...fastRouteParts(r),
    };
  });
  const total = entries.reduce(
    (n, e) => n + 26 + e.key.length + encoder.encode(e.head).length + e.body.length + e.vary.length,
    4,
  );
  const buf = new Uint8Array(total);
  const view = new DataView(buf.buffer);
  view.setUint32(0, entries.length, true);
  let off = 4;
  for (const e of entries) {
    const head = encoder.encode(e.head);
    view.setUint32(off, e.key.length, true);
    view.setUint16(off + 4, e.status, true);
    view.setUint32(off + 6, head.length, true);
    view.setUint32(off + 10, e.body.length, true);
    view.setUint32(off + 14, e.flags, true);
    view.setUint32(off + 18, e.ttlMs, true);
    view.setUint32(off + 22, e.vary.length, true);
    off += 26;
    buf.set(e.key, off); off += e.key.length;
    buf.set(head, off); off += head.length;
    buf.set(e.body, off); off += e.body.length;
    buf.set(e.vary, off); off += e.vary.length;
  }
  const rc = lib.yatta_server_set_fast_routes(handle, buf, BigInt(buf.length));
  if (rc < 0n) throw new Error(`yatta_server_set_fast_routes failed (${rc})`);
}

/** Percent-decode one path segment for a param value: the
 *  pathname arrives encoded, handlers/templates/validation
 *  see the decoded value (query values decode the same way
 *  via URLSearchParams). Malformed sequences stay raw. */
function decodeSegment(seg: string): string {
  if (!seg.includes("%")) return seg;
  try {
    return decodeURIComponent(seg);
  } catch {
    return seg;
  }
}

function matchFastPattern(
  routes: Record<string, FastRouteResponse> | undefined,
  method: string,
  pathname: string,
): { route: FastRouteResponse; params: Record<string, string>; key: string } | null {
  if (!routes) return null;
  const exactKey = `${method} ${pathname}`;
  const exact = routes[exactKey];
  if (exact) return { route: exact, params: {}, key: exactKey };
  for (const [key, route] of Object.entries(routes)) {
    const sp = key.indexOf(" ");
    if (sp < 0 || key.slice(0, sp) !== method) continue;
    const patSegs = key.slice(sp + 1).split("/");
    const actSegs = pathname.split("/");
    const params: Record<string, string> = {};
    let ok = true;
    for (let i = 0; i < patSegs.length; i++) {
      const seg = patSegs[i]!;
      if (seg === "*") {
        if (i !== patSegs.length - 1) { ok = false; break; } // trailing only
        params.rest = actSegs.slice(i).map(decodeSegment).join("/");
        return { route, params, key };
      }
      const actual = actSegs[i];
      if (actual === undefined) { ok = false; break; }
      if (seg.startsWith(":")) {
        if (!actual) { ok = false; break; }
        params[seg.slice(1)] = decodeSegment(actual);
      } else if (seg !== actual) { ok = false; break; }
    }
    if (ok && actSegs.length === patSegs.length) return { route, params, key };
  }
  return null;
}

function renderTemplateJs(
  tpl: string,
  req: Request,
  url: URL,
  params: Record<string, string>,
  body: string,
): string {
  // Lazily parsed JSON body for typed {{type:body.x}} only,
  // mirroring the Zig renderer: plain {{body.x}} renders empty,
  // typed renders the canonical value or null, json: composes
  // with a type prefix ({{json:number:params.id}}).
  let parsedBody: Record<string, unknown> | null = null;
  let bodyTried = false;
  const bodyField = (name: string): FieldVal => {
    if (!bodyTried) {
      bodyTried = true;
      if (body.trim() !== "") {
        try {
          const parsed: unknown = JSON.parse(body);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
            parsedBody = parsed as Record<string, unknown>;
        } catch {}
      }
    }
    return parsedBody ? bodyFieldVal(parsedBody[name]) : { present: false };
  };
  return tpl.replace(/\{\{\s*([^{}]*)\}\}/g, (_m, inner: string) => {
    let expr = inner.trim();
    let jsonEscape = false;
    if (expr.startsWith("json:")) {
      jsonEscape = true;
      expr = expr.slice(5).trim();
    }
    let type: FastRouteFieldType | null = null;
    const colon = expr.indexOf(":");
    if (colon > 0) {
      const maybe = expr.slice(0, colon);
      if ((FIELD_TYPES as readonly string[]).includes(maybe)) {
        type = maybe as FastRouteFieldType;
        expr = expr.slice(colon + 1).trim();
      }
    }
    let value: string;
    if (type !== null) {
      let fv: FieldVal = { present: false };
      if (expr.startsWith("params.")) {
        const v = params[expr.slice(7)];
        if (v !== undefined) fv = { present: true, raw: v };
      } else if (expr.startsWith("query.")) {
        const v = url.searchParams.get(expr.slice(6));
        if (v !== null) fv = { present: true, raw: v };
      } else if (expr.startsWith("headers.")) {
        const v = req.headers.get(expr.slice(8));
        if (v !== null) fv = { present: true, raw: v };
      } else if (expr.startsWith("body.")) {
        fv = bodyField(expr.slice(5));
      } else if (expr === "body") fv = { present: true, raw: body };
      else if (expr === "method") fv = { present: true, raw: req.method };
      else if (expr === "path") fv = { present: true, raw: url.pathname };
      value = typedFieldValue(type, fv) ?? "null";
    } else if (expr.startsWith("params.")) value = params[expr.slice(7)] ?? "";
    else if (expr.startsWith("query."))
      value = url.searchParams.get(expr.slice(6)) ?? "";
    else if (expr.startsWith("headers."))
      value = req.headers.get(expr.slice(8)) ?? "";
    else if (expr === "body") value = body;
    else if (expr === "method") value = req.method;
    else if (expr === "path") value = url.pathname;
    else value = "";
    // Cap before append, like Zig: a huge {{body}} must not
    // land whole in the rendered response.
    const capped = value.slice(0, 1024 * 1024);
    return jsonEscape ? JSON.stringify(capped).slice(1, -1) : capped;
  });
}

function bunFallback(opts: NativeServeOptions, reason: string): NativeServer {
  // Fail fast on a bad jsonShape/validate/rateLimit spec at
  // startup, like installFastRoutes does on the native lane,
  // not per request.
  for (const route of Object.values(opts.fastRoutes ?? {})) {
    effectiveTemplate(route);
    validateSpecLines(route);
  }
  // Local token buckets (route pattern + NUL + identity; NUL
  // cannot appear in a route key or header value, so identities
  // containing "|" cannot collide across routes), mirroring
  // the Zig bucket_shards semantics. Kept in this module:
  // reliability lives in ./index, which imports this file, so
  // importing it here would be circular. fullAt is when the
  // bucket refills to capacity — from then on it is identical
  // to a fresh bucket and may be evicted.
  const rateBuckets = new Map<
    string,
    { tokens: number; updated: number; fullAt: number }
  >();
  // Rotating eviction cursor: a full map sweeps at most 1024
  // entries per new identity, resuming where the last sweep
  // stopped, so expired buckets anywhere in the map are
  // eventually reached without an unbounded scan per request.
  let rateSweep: Iterator<[string, { fullAt: number }]> | null = null;
  const MAX_JS_CACHE_BYTES = 16 * 1024 * 1024;
  const jsCache = new Map<string, { expires: number; status: number; head: string; body: Uint8Array; bytes: number }>();
  let jsCacheBytes = 0;
  const server = Bun.serve({
    port: opts.port ?? 0,
    hostname: opts.hostname,
    idleTimeout: opts.idleTimeout,
    maxRequestBodySize: opts.maxRequestBodySize,
    reusePort: opts.reusePort,
    development: opts.development,
    tls: opts.tls,
    fetch: async (req: Request, srv: any) => {
      const url = new URL(req.url);
      const matched = matchFastPattern(opts.fastRoutes, req.method, url.pathname);
      const fast = matched?.route;
      // Rate limit runs first (before validation and any
      // fast-route serving), same order and 429 shape as Zig.
      if (fast?.rateLimit) {
        const rl = fast.rateLimit;
        const keySource = (rl.key ?? "ip").toLowerCase();
        const identity = (
          keySource === "ip"
            ? (srv.requestIP?.(req)?.address ?? "global")
            : (req.headers.get(keySource) ?? "global")
        ).slice(0, 256) || "global";
        const bucketKey = `${matched!.key}\0${identity}`;
        const now = Date.now();
        let bucket = rateBuckets.get(bucketKey);
        if (!bucket) {
          if (rateBuckets.size >= 65_536) {
            // Bounded sweep for expired (fully refilled, hence
            // fresh-equivalent) buckets before denying: without
            // eviction the first 65536 identities would 429
            // every new identity forever.
            let scanned = 0;
            while (scanned < 1024 && rateBuckets.size >= 65_536) {
              rateSweep ??= rateBuckets.entries();
              const next = rateSweep.next();
              if (next.done) {
                rateSweep = null;
                break;
              }
              scanned++;
              if (next.value[1].fullAt <= now) rateBuckets.delete(next.value[0]);
            }
          }
          // Cap mirrors Zig max_named; a new identity past the
          // cap (nothing expired to evict) is denied instead of
          // growing the map unbounded.
          if (rateBuckets.size >= 65_536)
            return Response.json({ error: "rate_limited" }, { status: 429 });
          bucket = { tokens: rl.capacity, updated: now, fullAt: now };
          rateBuckets.set(bucketKey, bucket);
        }
        bucket.tokens = Math.min(
          rl.capacity,
          bucket.tokens + (Math.max(now - bucket.updated, 0) / 1000) * rl.refillPerSec,
        );
        if (now > bucket.updated) bucket.updated = now;
        if (bucket.tokens < 1)
          return Response.json({ error: "rate_limited" }, { status: 429 });
        bucket.tokens -= 1;
        bucket.fullAt =
          rl.refillPerSec > 0
            ? now + ((rl.capacity - bucket.tokens) / rl.refillPerSec) * 1000
            : bucket.tokens >= rl.capacity
              ? now
              : Infinity;
      }
      // Validation runs before any fast-route serving (cache hit,
      // template, echo, static): a bad request gets the same 400
      // shape the Zig lane returns and never reaches the handler.
      // Body rules read a clone so echo/handler still see the body.
      let preBody: string | undefined;
      if (fast?.validate) {
        if (fast.validate.body && Object.keys(fast.validate.body).length > 0) {
          try {
            preBody = await req.clone().text();
          } catch {
            preBody = "";
          }
        }
        const issues = validateFastRouteRequest(fast, req, url, matched!.params, preBody ?? "");
        if (issues.length > 0)
          return Response.json({ error: "validation failed", issues }, { status: 400 });
      }
      if (fast?.cache) {
        const varyHeaders = (fast.cache.varyHeaders ?? []).map((h) => h.toLowerCase());
        // Mirror Zig cacheTry/cacheStore: credential-bearing
        // requests bypass unless explicitly varied on, and
        // private/no-store/no-cache/Set-Cookie never store.
        const credentialed =
          (req.headers.has("authorization") && !varyHeaders.includes("authorization")) ||
          (req.headers.has("cookie") && !varyHeaders.includes("cookie"));
        const vary = (fast.cache.varyHeaders ?? [])
          .map((h) => req.headers.get(h) ?? "")
          .join("\0");
        // Host is part of the key: the same path on two vhosts
        // must never share an entry.
        const cacheKey = `${req.method} ${url.protocol}//${url.host}${url.pathname}${url.search}\0${vary}`;
        const hit = credentialed ? undefined : jsCache.get(cacheKey);
        if (hit && hit.expires > Date.now()) {
          const headers: Record<string, string> = {};
          for (const line of hit.head.split("\r\n")) {
            const i = line.indexOf(":");
            if (i > 0) headers[line.slice(0, i)] = line.slice(i + 2);
          }
          return new Response(req.method === "HEAD" ? null : (hit.body as BodyInit), {
            status: hit.status,
            headers,
          });
        }
        const res = await opts.fetch(req, wrapBunServer(srv, reason));
        const cc = parseCacheControl(res?.headers.get("cache-control") ?? "");
        const zeroAge = (name: string): boolean => {
          const raw = cc.get(name);
          return raw !== undefined && (!/^\d+$/.test(raw) || Number(raw) <= 0);
        };
        // Vary names a selecting header: only store when every
        // named header is already in the key (configured
        // varyHeaders, or Host, which the key always carries).
        // Vary: * is never storable.
        const varyTokens = (res?.headers.get("vary") ?? "")
          .split(",")
          .map((t) => t.trim().toLowerCase())
          .filter((t) => t !== "");
        const varyUnkeyed = varyTokens.some(
          (t) => t === "*" || (t !== "host" && !varyHeaders.includes(t)),
        );
        const uncacheable =
          credentialed ||
          cc.has("private") || cc.has("no-store") || cc.has("no-cache") ||
          zeroAge("max-age") || zeroAge("s-maxage") ||
          varyUnkeyed;
        if (res && res.status === 200 && fast.cache.ttlMs > 0 && !uncacheable && !res.headers.has("set-cookie")) {
          const body = new Uint8Array(await res.clone().arrayBuffer());
          const headLines: string[] = [];
          res.headers.forEach((v, k) => {
            if (!["content-length", "transfer-encoding", "connection"].includes(k))
              headLines.push(`${k}: ${v}`);
          });
          const head = headLines.join("\r\n");
          const entryBytes = cacheKey.length + head.length + body.length;
          if (entryBytes <= MAX_JS_CACHE_BYTES) {
            if (jsCache.size >= 4096 || jsCacheBytes + entryBytes > MAX_JS_CACHE_BYTES) {
              jsCache.clear();
              jsCacheBytes = 0;
            }
            const prev = jsCache.get(cacheKey);
            if (prev) jsCacheBytes -= prev.bytes;
            jsCache.set(cacheKey, {
              expires: Date.now() + fast.cache.ttlMs,
              status: res.status,
              head,
              body,
              bytes: entryBytes,
            });
            jsCacheBytes += entryBytes;
          }
        }
        return res as any;
      }
      const fastTpl = fast ? effectiveTemplate(fast) : undefined;
      if (fast && fastTpl !== undefined) {
        const bodyText =
          preBody ??
          (req.method === "GET" || req.method === "HEAD" ? "" : await req.text());
        const rendered = renderTemplateJs(fastTpl, req, url, matched!.params, bodyText);
        const { status, head } = fastRouteParts(fast);
        const headers: Record<string, string> = {};
        for (const line of head.split("\r\n")) {
          const i = line.indexOf(":");
          if (i > 0) headers[line.slice(0, i)] = line.slice(i + 2);
        }
        return new Response(req.method === "HEAD" ? null : rendered, { status, headers });
      }
      if (fast?.echo) {
        return req.arrayBuffer().then(
          (ab) => new Response(ab, { status: fast.status ?? 200, headers: fast.headers }),
        ) as any;
      }
      if (fast) {
        const { status, head, body } = fastRouteParts(fast);
        const headers: Record<string, string> = {};
        for (const line of head.split("\r\n")) {
          const i = line.indexOf(":");
          if (i > 0) headers[line.slice(0, i)] = line.slice(i + 2);
        }
        return new Response(req.method === "HEAD" ? null : (body as BodyInit), { status, headers });
      }
      return opts.fetch(req, wrapBunServer(srv, reason)) as any;
    },
    websocket: opts.websocket as any,
    error: opts.error,
  } as any);
  return wrapBunServer(server, reason);
}

const bunWrappers = new WeakMap<object, NativeServer>();
function wrapBunServer(server: any, reason: string): NativeServer {
  let wrapped = bunWrappers.get(server);
  if (wrapped) return wrapped;
  wrapped = {
    port: server.port,
    hostname: server.hostname,
    url: server.url,
    native: false,
    fallbackReason: reason,
    ready: Promise.resolve(),
    stop: (force?: boolean) => server.stop(force),
    requestIP: (req: Request) => server.requestIP(req),
    upgrade: (req: Request, options?: any) => server.upgrade(req, options),
    publish: (topic: string, data: any) => server.publish(topic, data),
    subscriberCount: (topic: string) => server.subscriberCount(topic),
    stats: () => null,
  };
  bunWrappers.set(server, wrapped);
  return wrapped;
}

/** Zig workers when unset: scale with the host, bounded so a
 *  many-core box does not spawn a thread fleet by default. */
function defaultWorkerCount(): number {
  let parallelism = 32;
  try {
    parallelism = availableParallelism();
  } catch {}
  return Math.min(32, Math.max(2, parallelism));
}

/**
 * Start the native Zig HTTP/HTTPS server (Bun.serve fallback in auto
 * mode). Same handler either way; `server.native` tells the truth.
 */
export function nativeServe(opts: NativeServeOptions): NativeServer {
  // Range-check before FFI: u16/u32 wrap would silently bind a
  // different port or size than asked.
  if (opts.port !== undefined && (!Number.isInteger(opts.port) || opts.port < 0 || opts.port > 65535))
    throw new Error("port must be an integer between 0 and 65535");
  // Zero is not a silent default on any lane: Zig maps
  // max_body/idle_ms 0 to 10MiB/255s and clamps workers, so
  // accepting 0 here would run different limits than asked.
  if (opts.workers !== undefined && (!Number.isInteger(opts.workers) || opts.workers < 1 || opts.workers > 512))
    throw new Error("workers must be an integer between 1 and 512");
  if (opts.idleTimeout !== undefined && (!Number.isFinite(opts.idleTimeout) || opts.idleTimeout <= 0 || opts.idleTimeout > 86400))
    throw new Error("idleTimeout must be > 0 and <= 86400 seconds");
  if (opts.maxRequestBodySize !== undefined && (!Number.isSafeInteger(opts.maxRequestBodySize) || opts.maxRequestBodySize <= 0))
    throw new Error("maxRequestBodySize must be a positive safe integer");
  const mode = opts.native ?? (process.env.YATTA_NATIVE === "off" ? "off" : "auto");
  const handlerWorkers = opts.handlerWorkers ?? 0;
  if (
    !Number.isInteger(handlerWorkers) ||
    handlerWorkers < 0 ||
    handlerWorkers > 64
  ) {
    throw new Error("handlerWorkers must be an integer between 0 and 64");
  }
  if (handlerWorkers > 0) {
    if (!opts.handlerModule) {
      throw new Error("handlerWorkers requires handlerModule (module exporting fetch)");
    }
    if (opts.websocket) {
      throw new Error("handlerWorkers does not support websocket handlers yet");
    }
    if (opts.error) {
      console.warn(
        "[native-server] opts.error is ignored with handlerWorkers; export `error` from the handler module",
      );
    }
    if (opts.autoFastRoutes) {
      console.warn(
        "[native-server] autoFastRoutes is ignored with handlerWorkers (shared Zig table)",
      );
    }
    // Pre-check file paths before binding: a typo must throw
    // synchronously, not bind then tear down via ready:false.
    const hm = opts.handlerModule!;
    if (/^(\.|\/|file:|[A-Za-z]:[\\/])/.test(hm) || hm.includes("/")) {
      // fileURLToPath, not URL.pathname: percent-encoded
      // characters (%20 in a spaced directory) must decode,
      // and Windows drive/UNC forms must convert, or an
      // existing module reports not found.
      let filePath: string;
      try {
        filePath = hm.startsWith("file:") ? fileURLToPath(hm) : resolvePath(hm);
      } catch {
        throw new Error(`handlerModule not found: ${hm}`);
      }
      if (!existsSync(filePath))
        throw new Error(`handlerModule not found: ${hm}`);
    }
  }
  if (mode === "off") return bunFallback(opts, "native server off");
  const lib = zigServerSymbols();
  if (!lib || typeof lib.yatta_server_start !== "function") {
    if (mode === "required") throw new Error("yatta native server required but Zig library unavailable");
    return bunFallback(opts, "Zig native library unavailable");
  }
  const hostname = opts.hostname ?? "0.0.0.0";
  const hostBytes = encoder.encode(hostname);
  const certBytes = opts.tls ? encoder.encode(opts.tls.cert) : new Uint8Array(0);
  const keyBytes = opts.tls ? encoder.encode(opts.tls.key) : new Uint8Array(0);
  const outPort = new Uint16Array(1);
  // Single-thread loop is driven by the polling JS thread;
  // handlerWorkers poll from several threads, so force it off.
  // (Flag bit1 of the reusePort arg: Bun process.env writes do
  // not reach libc getenv in the Zig library.)
  const forceLoopThreads =
    (opts.handlerWorkers ?? 0) > 0 || opts.singleThread === false;
  const handle = lib.yatta_server_start(
    hostBytes,
    BigInt(hostBytes.length),
    opts.port ?? 0,
    opts.workers ?? defaultWorkerCount(),
    BigInt(opts.maxRequestBodySize ?? 10 * 1024 * 1024),
    (opts.idleTimeout ?? 255) * 1000,
    certBytes,
    BigInt(certBytes.length),
    keyBytes,
    BigInt(keyBytes.length),
    (opts.reusePort ? 1 : 0) | (forceLoopThreads ? 2 : 0),
    outPort,
  );
  if (handle < 0n) {
    const reason =
      handle === -3n
        ? "TLS key type not supported by native lane (RSA) — Bun.serve TLS"
        : handle === -4n
          ? "TLS cert/key parse failed in native lane"
          : handle === -2n
            ? "native bind/listen failed"
            : `native server start failed (${handle})`;
    if (mode === "required") throw new Error(`yatta native server required: ${reason}`);
    console.warn(`[native-server] ${reason}; falling back to Bun.serve`);
    return bunFallback(opts, reason);
  }
  try {
    if (opts.fastRoutes && typeof lib.yatta_server_set_fast_routes === "function") {
      installFastRoutes(lib, handle, opts.fastRoutes);
    }
  } catch (err) {
    lib.yatta_server_stop(handle, 1);
    throw err;
  }
  if (handlerWorkers > 0) {
    const impl = new NativeServerImpl(lib, handle, outPort[0]!, hostname, opts, false);
    const threads: Worker[] = [];
    // Relative handler paths resolve against the caller's cwd,
    // not the worker file's directory.
    const modulePath =
      /^(\.|\/|file:|[A-Za-z]:[\\/])/.test(opts.handlerModule!) ||
      opts.handlerModule!.includes("/")
        ? opts.handlerModule!.startsWith("file:")
          ? opts.handlerModule!
          : pathToFileURL(resolvePath(opts.handlerModule!)).href
        : opts.handlerModule!;
    const live = new Set<Worker>();
    let liveReady = 0;
    let initialReady = false;
    let readyResolve!: () => void;
    let readyReject!: (err: Error) => void;
    const ready = new Promise<void>((resolve, reject) => {
      readyResolve = resolve;
      readyReject = reject;
    });
    // Avoid unhandled rejection when nobody awaits ready.
    ready.catch(() => {});
    const readyTimer = setTimeout(() => {
      readyReject(
        new Error(
          `handler workers not ready within 10s (${liveReady}/${handlerWorkers})`,
        ),
      );
      void impl.stop(true);
    }, 10_000);
    (readyTimer as any).unref?.();
    impl.setOnStop(() => {
      clearTimeout(readyTimer);
      if (!initialReady)
        readyReject(new Error("server stopped before handler workers were ready"));
    });
    // Respawn: a worker that was live and dies is replaced with
    // exponential backoff (100ms doubling, 5s cap, 8 consecutive
    // short-lived deaths max per slot; a worker that lived 30s+
    // resets its slot). A worker that never became ready keeps
    // the old fail-fast semantics: ready rejects, and the server
    // stops when no poller remains.
    const slotDeaths = new Array<number>(handlerWorkers).fill(0);
    const workerDied = (
      worker: Worker,
      why: string,
      slot: number,
      wasReady: boolean,
      livedMs: number,
    ) => {
      if (!live.delete(worker)) return; // once per worker
      const ti = threads.indexOf(worker);
      if (ti >= 0) threads.splice(ti, 1);
      if (wasReady) liveReady--;
      impl.attachHandlerWorkers(threads, ready);
      console.error("[native-server:handler-worker]", why);
      worker.terminate();
      if (impl.stopping) return;
      if (!initialReady && !wasReady) {
        clearTimeout(readyTimer);
        readyReject(new Error(why));
        // Fail-fast: do not leave sibling workers running behind
        // a rejected ready promise with the port bound.
        void impl.stop(true);
        return;
      }
      if (livedMs >= 30_000) slotDeaths[slot] = 0;
      const deaths = ++slotDeaths[slot]!;
      if (deaths > 8) {
        console.error(
          `[native-server:handler-worker] slot ${slot} gave up after ${deaths} deaths; pool shrinks`,
        );
        if (!initialReady) {
          clearTimeout(readyTimer);
          readyReject(new Error(why));
        }
        if (live.size === 0) void impl.stop(true);
        return;
      }
      const delay = Math.min(5000, 100 * 2 ** (deaths - 1));
      const timer = setTimeout(() => {
        if (!impl.stopping) spawnWorker(slot);
      }, delay);
      (timer as any).unref?.();
    };
    const spawnWorker = (slot: number) => {
      const worker = new Worker(new URL("./handler-worker.ts", import.meta.url), {
        type: "module",
      } as any);
      const spawnedAt = Date.now();
      let counted = false;
      live.add(worker);
      threads.push(worker);
      impl.attachHandlerWorkers(threads, ready);
      worker.onerror = (event: any) => {
        workerDied(worker, String(event?.message ?? event), slot, counted, Date.now() - spawnedAt);
      };
      worker.onmessage = (event: MessageEvent) => {
        const data = event.data as any;
        if (data?.ready === true) {
          if (!counted) {
            counted = true;
            liveReady++;
            if (!initialReady && liveReady >= handlerWorkers) {
              initialReady = true;
              clearTimeout(readyTimer);
              readyResolve();
            }
          }
        } else if (data?.ready === false) {
          workerDied(
            worker,
            data.error ?? "handler worker failed to start",
            slot,
            counted,
            Date.now() - spawnedAt,
          );
        } else if (data?.dead) {
          workerDied(worker, "handler worker poll loop exited", slot, counted, Date.now() - spawnedAt);
        }
      };
      worker.postMessage({
        type: "start",
        handle: handle.toString(),
        modulePath,
        port: outPort[0]!,
        hostname,
        tls: !!opts.tls,
        hasCacheRoutes: Object.values(opts.fastRoutes ?? {}).some(
          (r) => r.cache,
        ),
      });
    };
    try {
      for (let slot = 0; slot < handlerWorkers; slot++) spawnWorker(slot);
    } catch (err) {
      clearTimeout(readyTimer);
      for (const w of threads) w.terminate();
      lib.yatta_server_stop(handle, 1);
      throw err;
    }
    impl.attachHandlerWorkers(threads, ready);
    return impl;
  }
  try {
    return new NativeServerImpl(lib, handle, outPort[0]!, hostname, opts);
  } catch (err) {
    lib.yatta_server_stop(handle, 1);
    throw err;
  }
}
