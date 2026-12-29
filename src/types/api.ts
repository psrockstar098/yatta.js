/**
 * Yatta API — type-safe HTTP routing and middleware for Bun.
 * Onion middleware, typed params, schema validation, CORS, cookies,
 * streaming. Entry points: `createAPI()`, `API`, `Context`,
 * `HttpError`, `ValidationError`, `routeRequest()`.
 */
import path from "node:path";
import { peerAddress } from "../func/peer";
import { isExplicitDevelopment, isProductionLike } from "./env_mode";
import { reportError } from "./error_reporter";

// ──────────────────────────────────────────────────────────────────────────
// Public types
// ──────────────────────────────────────────────────────────────────────────

export type RouteParams = Record<string, string>;

type CleanParam<P extends string> = P extends `...${infer CatchAll}`
  ? CatchAll
  : P;

export type ExtractRouteParams<Path extends string> =
  Path extends `${infer _Start}[${infer Param}]${infer Rest}`
    ? { [K in CleanParam<Param> | keyof ExtractRouteParams<Rest>]: string }
    : Path extends `${infer _Start}:${infer Param}/${infer Rest}`
      ? { [K in Param | keyof ExtractRouteParams<`/${Rest}`>]: string }
      : Path extends `${infer _Start}:${infer Param}`
        ? { [K in Param]: string }
        : {};

export interface Validator<T> {
  parse(data: unknown): T;
}

/**
 * Standard Schema (standardschema.dev) — the interface Zod, Valibot and
 * ArkType all implement. Accepting it means any of them validates a Yatta
 * body/query/params without an adapter, the same direction NestJS 12 took.
 */
export interface StandardSchemaV1<Output = unknown, Input = unknown> {
  readonly "~standard": {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (
      value: unknown,
    ) =>
      | { readonly value: Output }
      | { readonly issues: ReadonlyArray<{ readonly message: string }> }
      | Promise<
          | { readonly value: Output }
          | { readonly issues: ReadonlyArray<{ readonly message: string }> }
        >;
    readonly types?: { readonly input: Input; readonly output: Output };
  };
}

/** A `.parse()` validator (Zod-style) or any Standard Schema. */
export type SchemaValidator<T> = Validator<T> | StandardSchemaV1<T>;

/** Validate `data` with either validator shape; throws ValidationError. */
export async function validateSchema<T>(
  schema: SchemaValidator<T>,
  data: unknown,
): Promise<T> {
  try {
    if ("~standard" in schema) {
      const result = await schema["~standard"].validate(data);
      if ("issues" in result) {
        throw new ValidationError({ issues: result.issues });
      }
      return result.value;
    }
    return schema.parse(data);
  } catch (err) {
    if (err instanceof ValidationError) throw err;
    throw new ValidationError(err);
  }
}

/**
 * What a handler may return.
 *
 * Anything here is coerced into a Response by the router. Returning `undefined`
 * type-checks but is rejected at runtime, because a handler that returns nothing
 * is a bug rather than an empty success.
 */
export type HandlerResult =
  | Response
  | Record<string, unknown>
  | unknown[]
  | string
  | number
  | boolean
  | null
  | undefined;

export type Handler<TParams extends RouteParams = RouteParams> = (
  ctx: Context<TParams>,
) => HandlerResult | Promise<HandlerResult>;

/**
 * A middleware wraps the rest of the chain.
 *
 * Returning a value answers the request and skips everything below — that is how a
 * cache short-circuits. Returning nothing and not calling `next` continues the chain,
 * which is what a guard does: throw to deny, fall through to allow.
 *
 * The return type says `void` is allowed because that guard is the common case, and a
 * type that rejects it pushes people into `return next()` for no reason. Both shapes
 * are honoured at runtime; see `runMiddleware`.
 */
export type Middleware<TParams extends RouteParams = RouteParams> = (
  ctx: Context<TParams>,
  next: () => Response | Promise<Response>,
) => Response | void | Promise<Response | void>;

export type ErrorHandler<TParams extends RouteParams = RouteParams> = (
  error: unknown,
  ctx: Context<TParams>,
) => Response | Promise<Response>;

export type Method =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE"
  | "HEAD"
  | "OPTIONS"
  | "QUERY";

export interface CookieOptions {
  maxAge?: number;
  path?: string;
  domain?: string;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: "Strict" | "Lax" | "None";
}

export interface CorsOptions {
  origin?:
    | string
    | string[]
    | ((origin: string, req: Request) => boolean | string);
  methods?: Method[];
  headers?: string[];
  exposeHeaders?: string[];
  credentials?: boolean;
  maxAge?: number;
}

/**
 * Router options accepted by `createAPI`.
 */
export interface APIOptions {
  /**
   * Where the router reports an unrecognized handler failure — the ones it
   * answers with a 500. Defaults to `console.error`; point it at a structured
   * sink, or at a capturing array in a test, without changing the response.
   */
  errorLog?: (error: unknown) => void;
  /**
   * Storage made available to every handler as `ctx.storage`. A plain
   * storage manager and a tiered storage both satisfy the shape. When
   * absent, `ctx.storage` is undefined and handlers must check for it.
   */
  storage?: ContextStorage;
  /**
   * What happens when a route is registered that duplicates or shadows an
   * earlier one (same method, same shape — parameter names do not tell
   * routes apart). `"warn"` (default) reports it and keeps both, first
   * registered wins matching; `"throw"` fails at startup; `"allow"` is
   * silent for apps that register overrides on purpose.
   */
  routeConflictPolicy?: "allow" | "warn" | "throw";
  /** Called for each route conflict, in place of the default warning. */
  onRouteConflict?: (conflict: RouteConflict) => void;
}

/** A duplicate/shadowed route registration. */
export interface RouteConflict {
  method: Method;
  /** The path being registered. */
  path: string;
  /** The earlier path it duplicates or shadows. */
  conflictsWith: string;
}

export class HttpError extends Error {
  status: number;
  details?: unknown;
  /**
   * Stable machine-readable code serialized as `errorCode`, so API
   * consumers branch on it instead of parsing the message.
   */
  errorCode?: string;

  constructor(
    status: number,
    message: string,
    detailsOrOptions?: unknown,
  ) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    if (
      detailsOrOptions &&
      typeof detailsOrOptions === "object" &&
      ("errorCode" in detailsOrOptions || "details" in detailsOrOptions) &&
      Object.keys(detailsOrOptions).every(
        (k) => k === "errorCode" || k === "details",
      )
    ) {
      const opts = detailsOrOptions as { errorCode?: string; details?: unknown };
      this.errorCode = opts.errorCode;
      this.details = opts.details;
    } else {
      this.details = detailsOrOptions;
    }
  }
}

export class ValidationError extends HttpError {
  override cause: unknown;

  constructor(cause: unknown) {
    let message = "Invalid request body";
    let details: unknown = undefined;

    if (cause && typeof cause === "object") {
      if ("message" in cause && typeof (cause as any).message === "string") {
        message = (cause as any).message;
      }
      if ("issues" in cause) {
        details = (cause as any).issues;
      } else if ("errors" in cause) {
        details = (cause as any).errors;
      } else if ("details" in cause) {
        details = (cause as any).details;
      }
    } else if (cause instanceof Error) {
      message = cause.message;
    }

    super(400, message, { details, errorCode: "VALIDATION_ERROR" });
    this.name = "ValidationError";
    this.cause = cause;
  }
}

// ──────────────────────────────────────────────────────────────────────────
// Utilities
// ──────────────────────────────────────────────────────────────────────────

function safeDecodeURIComponent(str: string): string {
  try {
    return decodeURIComponent(str);
  } catch {
    return str;
  }
}

function sanitizeHeaderValue(val: string): string {
  return val.replace(/[\r\n;]/g, "").trim();
}

/**
 * One decoder for every capped body read.
 *
 * A `new TextDecoder()` per request is a per-request allocation on the body
 * path, and `TextDecoder` is stateless for `decode(bytes)` calls, so sharing
 * it changes nothing about the result.
 */
const utf8Decoder = new TextDecoder();

// ──────────────────────────────────────────────────────────────────────────
// Context
// ──────────────────────────────────────────────────────────────────────────

/**
 * Smallest storage surface a request handler needs. It is structural on
 * purpose: this router file imports nothing but `node:path`, so it cannot
 * import the storage types, and both the plain storage manager and the
 * tiered storage satisfy this shape (a manager gains `save` for it).
 */
export interface ContextStorageFileRef {
  put(data: unknown, options?: unknown): Promise<unknown>;
  write(data: unknown, options?: unknown): Promise<unknown>;
  read(): Promise<unknown>;
  text(): Promise<string>;
  json<T = unknown>(): Promise<T>;
  buffer(): Promise<Buffer>;
  exists(): Promise<boolean>;
  delete(): Promise<void>;
  serve(request?: Request | null, options?: unknown): Promise<Response>;
}

/** Storage as a handler sees it: save, file handles, and named disks. */
export interface ContextStorage {
  save(key: string, data: unknown, options?: unknown): Promise<unknown>;
  file(key: string): ContextStorageFileRef;
  disk?(name?: string): unknown;
}

/** Optional values a Context is built with, beyond request and params. */
export interface ContextInit {
  /** Storage made available as `ctx.storage`, when the app configured one. */
  storage?: ContextStorage;
  /**
   * The request URL, already parsed by the caller. The router parses it once
   * on the way in and hands it over, instead of every layer parsing
   * `req.url` again (~230ns a parse, measured).
   */
  url?: URL;
}

export class Context<TParams extends RouteParams = RouteParams> {
  readonly req: Request;
  readonly params: TParams;
  readonly url: URL;
  private _state: Record<string, unknown> | undefined;

  /**
   * Per-request scratch space shared by middleware and handlers.
   * Lazily allocated: most requests never touch it, so the common
   * dispatch should not pay an object allocation for it. First access
   * creates (and memoizes) the same plain object the eager field held.
   */
  get state(): Record<string, unknown> {
    return (this._state ??= {});
  }

  set state(value: Record<string, unknown>) {
    this._state = value;
  }

  /**
   * Storage for this request, when the app configured one — either via
   * `createAPI({ storage })`, `api.withStorage(storage)`, or the
   * Context constructor itself. Absent when no storage is configured;
   * handlers that need it should check, not assume. Middleware may also
   * assign it, the same way it shares anything else on the request.
   */
  storage?: ContextStorage;

  private cachedCookies?: Record<string, string>;
  private rawBodyParsed = false;
  private rawBodyData: unknown;
  private rawBodyPromise: Promise<void> | null = null;
  private rawFormData?: FormData;

  constructor(req: Request, params: TParams, init?: ContextInit) {
    this.req = req;
    this.params = params;
    this.url = init?.url ?? new URL(req.url);
    this.storage = init?.storage;
  }

  /**
   * Query parameters as strings.
   *
   * Built on a null-prototype object. A plain `{}` inherits from
   * `Object.prototype`, so `?constructor=1` found the inherited `constructor`, decided
   * the key was already set, and `query().constructor` came back as a function
   * instead of a parameter. `?__proto__=1` was worse: it reached the prototype
   * itself. Both are reachable by anyone who can send a URL, and `__proto__` is a
   * prototype-pollution primitive, not a crash.
   */
  query(): Record<string, string> {
    const out: Record<string, string> = Object.create(null);
    for (const [key, value] of this.url.searchParams.entries()) {
      if (out[key] === undefined) {
        out[key] = value;
      }
    }
    return out;
  }

  /**
   * Query parameters as arrays, one entry per repetition.
   *
   * Null-prototype for the same reason as {@link query}. The crash was worse here:
   * `if (!out[key]) out[key] = []` skipped the assignment for `constructor`, because
   * the inherited value was truthy, and then `.push` was called on a function — so
   * `?constructor=1` was a 500 on *every* route, and `?toString=1` or
   * `?hasOwnProperty=1` were too.
   */
  queryAll(): Record<string, string[]> {
    const out: Record<string, string[]> = Object.create(null);
    for (const [key, value] of this.url.searchParams.entries()) {
      if (out[key] === undefined) out[key] = [];
      out[key].push(value);
    }
    return out;
  }

  /** Query parameters validated/coerced by a schema (Zod or Standard Schema). */
  async validatedQuery<T>(schema: SchemaValidator<T>): Promise<T> {
    return validateSchema(schema, this.query());
  }

  /** Route params validated/coerced by a schema, e.g. `id` to a number. */
  async validatedParams<T>(schema: SchemaValidator<T>): Promise<T> {
    return validateSchema(schema, this.params);
  }

  private checkBodySize(rawLength: string | null, maxBytes = 10 * 1024 * 1024) {
    const cl = rawLength;
    if (cl && parseInt(cl, 10) > maxBytes) {
      throw new HttpError(413, `Payload Too Large: exceeded ${maxBytes} bytes`);
    }
  }

  /**
   * True when `content-length` is a non-negative integer that fits the cap.
   *
   * In that case the body's size is already known and nothing needs to be
   * counted while it is read, so the native reader can be used. Reading
   * `req.body` chunk by chunk costs about 37µs per request in Bun against
   * about 1.6µs for `req.text()`: every chunk is a promise round-trip, and a
   * ~50-byte JSON body still pays several. This is the difference between a
   * write endpoint that costs 86µs and one that costs 50µs.
   *
   * An absent or malformed length must not take this path: a chunked body has
   * no size to trust, and the streamed cap is the only thing standing between
   * it and an out-of-memory crash.
   */
  private hasDeclaredLengthWithin(rawLength: string | null, maxBytes: number): boolean {
    if (rawLength === null) return false;
    const length = Number(rawLength);
    return Number.isInteger(length) && length >= 0 && length <= maxBytes;
  }

  async json<T = unknown>(
    schema?: SchemaValidator<T>,
    options?: { maxBytes?: number },
  ): Promise<T> {
    const maxBytes = options?.maxBytes ?? 10 * 1024 * 1024;
    // One header read for both the size check and the declared-length test:
    // each used to read it separately, and the two disagree on purpose —
    // checkBodySize uses parseInt, hasDeclaredLengthWithin uses Number — so
    // the raw string is passed through, not a shared parsed number.
    const rawLength = this.req.headers.get("content-length");
    this.checkBodySize(rawLength, maxBytes);
    if (!this.rawBodyParsed) {
      // Memoize the in-flight read: concurrent json() calls used to
      // race req.text() and the loser rejected "ReadableStream is
      // locked" instead of sharing the parsed body.
      this.rawBodyPromise ??= (async () => {
        const bodyText = this.hasDeclaredLengthWithin(rawLength, maxBytes)
          ? await this.req.text()
          : await this.readCappedText(maxBytes);
        this.rawBodyData = JSON.parse(bodyText);
        this.rawBodyParsed = true;
      })();
      try {
        await this.rawBodyPromise;
      } catch (err) {
        this.rawBodyPromise = null;
        if (err instanceof HttpError) throw err;
        throw new ValidationError(err);
      }
    }
    if (!schema) return this.rawBodyData as T;
    return validateSchema(schema, this.rawBodyData);
  }

  /**
   * Read request body as text, enforcing maxBytes during streaming.
   * Throws HttpError(413) if the body exceeds the limit.
   *
   * This is the path for bodies of unknown size (no usable `content-length`).
   * It exists because the old code parsed the whole body first and checked
   * size afterwards, so a chunked multi-GB payload OOM'd the process before
   * the 413 could be written. Bodies with a declared length skip it — see
   * `hasDeclaredLengthWithin`.
   */
  private async readCappedText(maxBytes: number): Promise<string> {
    const body = this.req.body;
    if (!body) return "";

    const reader = body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          throw new HttpError(413, `Payload Too Large: exceeded ${maxBytes} bytes`);
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    const combined = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return utf8Decoder.decode(combined);
  }

  /**
   * Form-data path for bodies of unknown size. It wraps the request body in
   * a counting stream and hands the result to a new `Request`, because
   * `formData()` has no byte limit of its own. Bodies with a declared length
   * skip it — see `hasDeclaredLengthWithin`.
   */
  private async readCappedFormData(maxBytes: number): Promise<FormData> {
    const body = this.req.body;
    if (!body) return this.req.formData();

    const cappedBody = new ReadableStream({
      start: async (controller) => {
        const reader = body.getReader();
        let total = 0;
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            total += value.byteLength;
            if (total > maxBytes) {
              controller.error(new HttpError(413, `Payload Too Large: exceeded ${maxBytes} bytes`));
              return;
            }
            controller.enqueue(value);
          }
          controller.close();
        } finally {
          reader.releaseLock();
        }
      },
    });
    const cappedReq = new Request(this.req.url, {
      method: this.req.method,
      headers: this.req.headers,
      body: cappedBody,
      // @ts-ignore - duplex required for streaming body
      duplex: "half",
    });
    return cappedReq.formData();
  }

  async formData<T = FormData>(
    schema?: SchemaValidator<T>,
    options?: { maxBytes?: number },
  ): Promise<T> {
    const maxBytes = options?.maxBytes ?? 10 * 1024 * 1024;
    // One header read, same as json(): the raw string goes to both helpers.
    const rawLength = this.req.headers.get("content-length");
    this.checkBodySize(rawLength, maxBytes);
    if (!this.rawFormData) {
      try {
        this.rawFormData = this.hasDeclaredLengthWithin(rawLength, maxBytes)
          ? await this.req.formData()
          : await this.readCappedFormData(maxBytes);
      } catch (err) {
        if (err instanceof HttpError) throw err;
        throw new ValidationError(err);
      }
    }
    if (!schema) return this.rawFormData as unknown as T;

    // Convert FormData to object for schema validators like Zod.
    //
    // Null-prototype, for the same reason as `query()` and `cookies()`: a
    // plain `{}` made `key in dataObj` true for inherited names, so a single
    // `constructor` field was treated as a repeat and came back as an array
    // `[Object, value]`, and a `__proto__` field assigned through the
    // prototype setter — silently swallowed as a key while corrupting the
    // result object's prototype before the schema ever saw it.
    const dataObj: Record<string, any> = Object.create(null);
    for (const [key, value] of this.rawFormData.entries()) {
      if (Object.prototype.hasOwnProperty.call(dataObj, key)) {
        if (Array.isArray(dataObj[key])) {
          dataObj[key].push(value);
        } else {
          dataObj[key] = [dataObj[key], value];
        }
      } else {
        dataObj[key] = value;
      }
    }

    return validateSchema(schema, dataObj);
  }

  cookies(): Record<string, string> {
    if (this.cachedCookies) return this.cachedCookies;

    const header = this.req.headers.get("cookie") ?? "";
    // Null-prototype. A cookie named `__proto__` would otherwise be assigned
    // *through* the prototype rather than as a key, so it silently vanished from
    // `Object.keys` — and `ctx.cookies().__proto__` returned the prototype instead of
    // the cookie. The same hazard as `query()`, reached by a header this time.
    const out: Record<string, string> = Object.create(null);

    for (const pair of header.split(";")) {
      const trimmed = pair.trim();
      if (!trimmed) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = safeDecodeURIComponent(trimmed.slice(0, eq));
      const value = safeDecodeURIComponent(trimmed.slice(eq + 1));
      out[key] = value;
    }

    this.cachedCookies = out;
    return out;
  }

  header(name: string): string | null {
    return this.req.headers.get(name);
  }
}

/**
 * Intern the request method: the common verbs arrive already uppercase
 * from the server, so return the shared literal instead of allocating
 * a fresh `toUpperCase()` string per request. Anything else (lowercase
 * or custom verbs) takes the old path and is uppercased exactly as
 * before.
 */
function internMethod(method: string): Method {
  switch (method) {
    case "GET":
    case "POST":
    case "PUT":
    case "PATCH":
    case "DELETE":
    case "HEAD":
    case "OPTIONS":
    case "QUERY":
      return method;
    default:
      return method.toUpperCase() as Method;
  }
}

/** True for promises and foreign thenables (sync-propagating dispatch). */
function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    value !== null &&
    (typeof value === "object" || typeof value === "function") &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

// ──────────────────────────────────────────────────────────────────────────
// API Router
// ──────────────────────────────────────────────────────────────────────────

export class API<TParams extends RouteParams = RouteParams> {
  private readonly declaredPath: string;
  private routes = new Map<Method, Handler<TParams>>();
  private subRoutes: Array<{
    method: Method;
    path: string;
    handler: Handler<any>;
    specificity: number;
    /** Pattern split into segments at registration so the matching loop
     *  doesn't re-split it on every request. */
    segments: string[];
  }> = [];
  private mounts: Array<{ prefix: string; router: API<any> }> = [];

  private middlewareStack: Middleware<TParams>[] = [];
  private errorHandler?: ErrorHandler<TParams>;
  private corsOptions?: CorsOptions;
  private errorLog?: (error: unknown) => void;
  private routeConflictPolicy: "allow" | "warn" | "throw";
  private onRouteConflict?: (conflict: RouteConflict) => void;

  // Cache: request method -> pre-filtered (incl. HEAD->GET fallback) and
  // pre-sorted (specificity descending) sub-routes. Rebuilt lazily after
  // any route registration; avoids re-filtering/re-sorting per request.
  private routeCache = new Map<Method, typeof this.subRoutes>();
  // Cache: method (or "ALL" for every method) -> the first-segment index
  // over the same candidates. Rebuilt lazily; invalidated with the rest.
  private routeIndexCache = new Map<Method | "ALL", RouteIndex>();
  // Cache: request method -> exact request path -> the handler the matching
  // loop would select, with its params. O(1) hit for static-path requests.
  // Built lazily from the sorted candidates; invalidated on registration.
  private exactRouteCache = new Map<
    Method,
    Map<string, { handler: Handler<any>; params: Record<string, string>; routePath: string }>
  >();

  /**
   * Storage handed to every handler as `ctx.storage`, when configured.
   * A mounted child router keeps its own value when it has one, and
   * otherwise inherits its parent's at request time.
   */
  storage?: ContextStorage;

  constructor(path = "", options: APIOptions = {}) {
    this.declaredPath = path === "/" ? "" : path.replace(/\/$/, "");
    this.errorLog = options.errorLog;
    this.storage = options.storage;
    this.routeConflictPolicy = options.routeConflictPolicy ?? "warn";
    this.onRouteConflict = options.onRouteConflict;
  }

  /**
   * Attach storage to this router after construction, for apps that
   * build storage after their routes. Same effect as the constructor
   * option; later calls replace earlier ones.
   */
  withStorage(storage: ContextStorage): this {
    this.storage = storage;
    return this;
  }

  get(handler: Handler<TParams>): this;
  get(path: string, handler: Handler<any>): this;
  get(
    pathOrHandler: string | Handler<TParams>,
    maybeHandler?: Handler<any>,
  ): this {
    return this.register("GET", pathOrHandler, maybeHandler);
  }

  post(handler: Handler<TParams>): this;
  post(path: string, handler: Handler<any>): this;
  post(
    pathOrHandler: string | Handler<TParams>,
    maybeHandler?: Handler<any>,
  ): this {
    return this.register("POST", pathOrHandler, maybeHandler);
  }

  put(handler: Handler<TParams>): this;
  put(path: string, handler: Handler<any>): this;
  put(
    pathOrHandler: string | Handler<TParams>,
    maybeHandler?: Handler<any>,
  ): this {
    return this.register("PUT", pathOrHandler, maybeHandler);
  }

  patch(handler: Handler<TParams>): this;
  patch(path: string, handler: Handler<any>): this;
  patch(
    pathOrHandler: string | Handler<TParams>,
    maybeHandler?: Handler<any>,
  ): this {
    return this.register("PATCH", pathOrHandler, maybeHandler);
  }

  delete(handler: Handler<TParams>): this;
  delete(path: string, handler: Handler<any>): this;
  delete(
    pathOrHandler: string | Handler<TParams>,
    maybeHandler?: Handler<any>,
  ): this {
    return this.register("DELETE", pathOrHandler, maybeHandler);
  }

  head(handler: Handler<TParams>): this;
  head(path: string, handler: Handler<any>): this;
  head(
    pathOrHandler: string | Handler<TParams>,
    maybeHandler?: Handler<any>,
  ): this {
    return this.register("HEAD", pathOrHandler, maybeHandler);
  }

  options(handler: Handler<TParams>): this;
  options(path: string, handler: Handler<any>): this;
  options(
    pathOrHandler: string | Handler<TParams>,
    maybeHandler?: Handler<any>,
  ): this {
    return this.register("OPTIONS", pathOrHandler, maybeHandler);
  }

  /**
   * HTTP QUERY (RFC 10008): a safe, idempotent method with a body — for
   * searches too complex for a query string. Named `query` like Nest's
   * `QueryMethod()`; it registers a route, it does not read `?a=b`.
   */
  query(handler: Handler<TParams>): this;
  query(path: string, handler: Handler<any>): this;
  query(
    pathOrHandler: string | Handler<TParams>,
    maybeHandler?: Handler<any>,
  ): this {
    return this.register("QUERY", pathOrHandler, maybeHandler);
  }

  private register(
    method: Method,
    pathOrHandler: string | Handler<TParams>,
    maybeHandler?: Handler<any>,
  ): this {
    if (typeof pathOrHandler === "string") {
      this.checkRouteConflict(method, pathOrHandler);
      this.subRoutes.push({
        method,
        path: pathOrHandler,
        handler: maybeHandler!,
        specificity: specificityOf(pathOrHandler),
        segments: segmentsOf(pathOrHandler),
      });
      this.invalidateRouteCache();
    } else {
      if (this.routes.has(method)) {
        this.reportRouteConflict({ method, path: "/", conflictsWith: "/" });
      }
      this.routes.set(method, pathOrHandler);
    }
    this.invalidateCorsMethods();
    return this;
  }

  private checkRouteConflict(method: Method, path: string): void {
    if (this.routeConflictPolicy === "allow") return;
    const shape = routeShape(path);
    for (const r of this.subRoutes) {
      if (r.method === method && routeShape(r.path) === shape) {
        this.reportRouteConflict({ method, path, conflictsWith: r.path });
        return;
      }
    }
  }

  private reportRouteConflict(conflict: RouteConflict): void {
    const message =
      `Route conflict: ${conflict.method} ${conflict.path} duplicates or ` +
      `shadows ${conflict.method} ${conflict.conflictsWith} ` +
      `(parameter names do not tell routes apart)`;
    if (this.routeConflictPolicy === "throw") throw new Error(message);
    if (this.onRouteConflict) this.onRouteConflict(conflict);
    else console.warn(message);
  }

  use(middleware: Middleware<TParams>): this {
    this.middlewareStack.push(middleware);
    return this;
  }

  /**
   * Add rate limiting middleware to this API.
   *
   * Uses a simple in-memory token bucket. For distributed rate limiting
   * across multiple processes, use Redis/Valkey with the rate-limiter-flexible
   * package directly.
   *
   * @param options.maxRequests Maximum requests per window per key
   * @param options.windowMs Time window in milliseconds
   * @param options.getKey Optional function to extract the rate limit key
   *   (defaults to the peer address recorded at the edge, then a global
   *   bucket — never a client-supplied header unless trustProxy is set)
   * @param options.trustProxy Opt-in: read X-Forwarded-For. Only safe
   *   behind a proxy that appends to it; see trustedProxyCount.
   * @param options.trustedProxyCount How many trusted proxies append to
   *   X-Forwarded-For (default 1). The client is counted back that many
   *   entries from the right; the leftmost entry is client-written and
   *   is never trusted.
   * @param options.getClientIp Optional peer-address resolver, e.g.
   *   `(req) => server.requestIP(req)?.address`. Falls back to the peer
   *   address recorded at the edge.
   */
  rateLimit(options: {
    maxRequests: number;
    windowMs: number;
    /**
     * Cap on distinct keys that may hold their own bucket.
     *
     * Not performance tuning: with `trustProxy` on (or a custom `getKey` reading
     * a client header) new keys can be minted by the attacker. Past this cap new
     * keys fall into one shared bucket instead. Defaults
     * to 100,000; must be a finite number of at least 1.
     */
    maxKeys?: number;
    trustProxy?: boolean;
    trustedProxyCount?: number;
    getClientIp?: (req: Request) => string | undefined;
    getKey?: (ctx: Context<TParams>) => string;
  }): this {
    const buckets = new Map<string, { count: number; resetAt: number }>();
    const { maxRequests, windowMs, getKey } = options;

    /*
     * Checked here rather than assumed.
     *
     * The comparison below is `bucket.count > maxRequests`, and `count > NaN` is
     * false — so a NaN did not fail the limit, it removed it. Every request was
     * answered 200 and the limiter never fired, which is the worst direction for a
     * control whose only job is to refuse some requests.
     *
     * The likely source is the obvious one: `maxRequests: Number(process.env.RATE_MAX)`,
     * where an unset variable gives NaN. The same shape made `maxSize: NaN` disable the
     * storage cap and `ttl: NaN` mean "never expires" in the cache; this is the fourth
     * instance of a guard written so that a non-finite value silently selects "no
     * limit".
     *
     * `windowMs: 0` is rejected too: the bucket's resetAt is then `now`, so it resets
     * on the next millisecond and the limit never accumulates either.
     */
    if (!Number.isFinite(maxRequests) || maxRequests < 1) {
      throw new TypeError(
        `rateLimit(): maxRequests must be a finite number of at least 1, got ${maxRequests}. ` +
          `A non-finite value disables the limit entirely rather than failing it.`,
      );
    }
    if (!Number.isFinite(windowMs) || windowMs < 1) {
      throw new TypeError(
        `rateLimit(): windowMs must be a finite number of at least 1, got ${windowMs}. ` +
          `A zero window resets the bucket on every request, so the limit never accumulates.`,
      );
    }

    /*
     * SECURITY (audit 2026-12-11): the default key used to be the leftmost
     * X-Forwarded-For entry — a header any direct client can forge, so
     * rotating it minted a fresh bucket per request and the limit never
     * fired. The default is now the peer address recorded at the edge
     * (func/peer.ts, set from server.requestIP in fetch()), or the shared
     * "global" bucket when no peer is known (in-process calls). Forwarded
     * headers are read only under explicit trustProxy, and then counted
     * back from the RIGHT past trustedProxyCount entries — the entries a
     * trusted proxy appended — exactly as func/ratelimit.ts and auth do.
     * Never enable trustProxy on an app clients can reach directly.
     */
    const trustedProxyCount = options.trustedProxyCount ?? 1;
    if (!Number.isFinite(trustedProxyCount) || trustedProxyCount < 0) {
      throw new TypeError(
        `rateLimit(): trustedProxyCount must be a finite number of at least 0, got ${String(options.trustedProxyCount)}.`,
      );
    }
    const defaultGetKey = (ctx: Context<TParams>): string => {
      let ip: string | undefined;
      try {
        ip = options.getClientIp?.(ctx.req);
      } catch {
        ip = undefined;
      }
      if (!ip) ip = peerAddress(ctx.req);
      if (options.trustProxy) {
        const forwarded = ctx.req.headers.get("x-forwarded-for");
        if (forwarded) {
          const parts = forwarded
            .split(",")
            .map((entry) => entry.trim())
            .filter(Boolean);
          if (parts.length > 0) {
            ip =
              parts[Math.max(0, parts.length - 1 - trustedProxyCount)] ?? ip;
          }
        }
      }
      // Fold the IPv4-mapped IPv6 spelling, or one client holds two buckets.
      if (ip?.startsWith("::ffff:")) {
        const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
        if (mapped) ip = mapped[1];
      }
      return ip || "global";
    };

    // The shared bucket that new keys fall into when the key cap is reached. With
    // trustProxy on or a header-derived getKey, every forged value is a new key,
    // and without a cap every new key is a new bucket — map growth an attacker steers directly,
    // plus, once the old `size > 10000` cleanup triggered with mostly-live buckets,
    // an O(n) scan per request that deleted nothing. The fallback keeps the map
    // bounded and makes further forged keys share the budget they should have had.
    const GLOBAL_KEY = "global";
    const maxKeys = Number(options.maxKeys ?? 100_000);
    if (!Number.isFinite(maxKeys) || maxKeys < 1) {
      throw new TypeError(
        `rateLimit(): maxKeys must be a finite number of at least 1, got ${String(options.maxKeys)}. ` +
          "The key cap bounds check-store growth when the key header is attacker-controlled, so an unset value must not disable it.",
      );
    }

    // Sweeping by time rather than by size: size-gated cleanup only runs when the
    // attack has already grown the map, and then can't help for live buckets.
    let lastSweep = 0;
    const sweepExpired = (now: number): number => {
      let removed = 0;
      for (const [key, bucket] of buckets) {
        if (now > bucket.resetAt) {
          buckets.delete(key);
          removed++;
        }
      }
      lastSweep = now;
      return removed;
    };

    // Sync middleware: the bucket check never awaits, so it should not
    // force the dispatch chain async (see sync-propagating handle()).
    this.use((ctx, next) => {
      const now = Date.now();

      // Housekeeping rides the request path (per engine convention: no timers to
      // clean up, no work after shutdown). One scan per window halves the memory a
      // completed window holds; the size gate below is for caps, not sweeps.
      if (now - lastSweep >= windowMs) {
        sweepExpired(now);
      }

      let key = getKey ? getKey(ctx) : defaultGetKey(ctx);

      if (!buckets.has(key)) {
        if (buckets.size >= maxKeys) {
          // A window boundary has passed since the cap: expired keys can be swept,
          // and if that frees a slot the key keeps its own bucket.
          if (now - lastSweep >= windowMs) sweepExpired(now);
          if (buckets.size >= maxKeys) key = GLOBAL_KEY;
        }
      }

      let bucket = buckets.get(key);
      if (!bucket || now > bucket.resetAt) {
        bucket = { count: 0, resetAt: now + windowMs };
        buckets.set(key, bucket);
      }

      bucket.count++;

      if (bucket.count > maxRequests) {
        const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
        return new Response(
          JSON.stringify({ error: "Too many requests" }),
          {
            status: 429,
            headers: {
              "content-type": "application/json",
              "retry-after": String(retryAfter),
            },
          }
        );
      }

      // The map is bounded by the key cap now; this removes the old size-triggered
      // full scan, which ran per request past 10k entries even when nothing was
      // expirable. Expired buckets still get reclaimed, one sweep per window.
      return next();
    });

    return this;
  }

  onError(handler: ErrorHandler<TParams>): this {
    this.errorHandler = handler;
    return this;
  }

  mount(prefix: string, router: API<any>): this {
    const clean = prefix === "/" ? "" : prefix.replace(/\/$/, "");
    this.mounts.push({ prefix: clean, router });
    this.mounts.sort((a, b) => b.prefix.length - a.prefix.length);
    this.invalidateCorsMethods();
    return this;
  }

  /**
   * Drop the precomputed route caches. Called on every route registration;
   * the caches are rebuilt lazily on the next request.
   */
  private invalidateRouteCache(): void {
    this.routeCache.clear();
    this.exactRouteCache.clear();
    this.routeIndexCache.clear();
  }

  /**
   * Sub-routes eligible for `method` (HEAD also sees GET routes),
   * pre-sorted by specificity descending — the exact order the matching
   * loop iterates. Cached per method; invalidated on registration.
   */
  private getCandidates(method: Method): typeof this.subRoutes {
    let list = this.routeCache.get(method);
    if (!list) {
      list = this.subRoutes
        .filter(
          (r) =>
            r.method === method || (method === "HEAD" && r.method === "GET"),
        )
        .sort((a, b) => b.specificity - a.specificity);
      this.routeCache.set(method, list);
    }
    return list;
  }

  /**
   * Exact-path winners for `method`: request path -> the handler (plus
   * params) the matching loop would select for that exact path. The winner
   * is resolved by simulating the original first-match-wins scan over the
   * specificity-sorted candidates, so parameterized and wildcard routes
   * that outrank a static route keep their precedence.
   */
  private getExactCache(
    method: Method,
  ): Map<string, { handler: Handler<any>; params: Record<string, string>; routePath: string }> {
    let map = this.exactRouteCache.get(method);
    if (!map) {
      map = new Map();
      const candidates = this.getCandidates(method);
      const seen = new Set<string>();
      for (const cand of candidates) {
        if (!isStaticPath(cand.path)) continue;
        // Mirror the "/" special case in the matching loop.
        const keys = cand.path === "/" ? ["/", ""] : [cand.path];
        for (const key of keys) {
          if (seen.has(key)) continue;
          seen.add(key);
          for (const w of candidates) {
            let params: Record<string, string> | null;
            if (
              w.path === key ||
              (w.path === "/" && (key === "" || key === "/"))
            ) {
              params = {};
            } else {
              params = matchPattern(w.path, key);
            }
            if (params !== null) {
              map.set(key, {
                handler: w.handler,
                params,
                routePath: w.path,
              });
              break;
            }
          }
        }
      }
      this.exactRouteCache.set(method, map);
    }
    return map;
  }

  /**
   * First-segment index over a specificity-sorted candidate list.
   *
   * The old matching loop scanned every candidate per request, so a param
   * match on 100 routes cost ~12.7µs and a miss ~18.4µs (measured) — linear
   * in the route count. The index narrows the scan to the routes that can
   * possibly match this path:
   *
   *   fixed:      fixed-length patterns, by segment count, then by their
   *               literal first segment (param-first patterns cannot be
   *               keyed by value, so they live one level up, by count).
   *   paramFirst: fixed-length patterns whose first segment is a `:param`
   *               or `[param]`, by segment count.
   *   catchAll:   patterns containing a terminal `**` or `[...slug]`,
   *               which match many lengths and so cannot be bucketed.
   *   root:       zero-segment patterns (`"/"`).
   *
   * Within one segment count, a literal first segment strictly outranks a
   * param first segment (the first segment's rank dominates every later
   * segment — the max later-segment difference is smaller than one rank
   * step at the first segment), so fixed patterns are tried literal-bucket
   * first, param-bucket second, with no re-sort. Catch-alls interleave
   * with fixed patterns by specificity (their scores are computed over
   * their own segment lists), so when any catch-all exists the small
   * gathered set is re-sorted by specificity — stable, so registration
   * order still breaks ties. Without catch-alls there is no sort at all.
   *
   * The gathered set is exactly the set the linear scan could have
   * matched (a fixed pattern with a different segment count, or a literal
   * first segment that differs, cannot match), in the same order — so
   * matching through the index is behaviour-identical to the scan.
   */
  private getRouteIndex(method: Method | "ALL"): RouteIndex {
    let index = this.routeIndexCache.get(method);
    if (!index) {
      const source =
        method === "ALL"
          ? [...this.subRoutes].sort((a, b) => b.specificity - a.specificity)
          : this.getCandidates(method);
      index = buildRouteIndex(source);
      this.routeIndexCache.set(method, index);
    }
    return index;
  }

  /**
   * Candidates from `index` that can match a path with `pathSegs`, in
   * specificity order (the order the old linear scan tried them).
   */
  private indexedCandidates(
    index: RouteIndex,
    pathSegs: string[],
  ): typeof this.subRoutes {
    const k = pathSegs.length;
    const gathered: typeof this.subRoutes = [];
    if (k === 0) {
      gathered.push(...index.root);
    } else {
      const byFirst = index.fixed.get(k);
      if (byFirst) {
        const literal = byFirst.get(pathSegs[0]!);
        if (literal) gathered.push(...literal);
      }
      const paramFirst = index.paramFirst.get(k);
      if (paramFirst) gathered.push(...paramFirst);
    }
    if (index.catchAll.length > 0) {
      gathered.push(...index.catchAll);
      gathered.sort((a, b) => b.specificity - a.specificity);
    }
    return gathered;
  }

  /**
   * The first sub-route (in scan order) matching `path`, or null.
   * Preserves the scan's `path === pattern` shortcut and the `"/"`
   * special case exactly.
   */
  private findSubRoute(
    method: Method,
    path: string,
    pathSegs: string[],
  ): {
    handler: Handler<any>;
    params: Record<string, string>;
    routePath: string;
  } | null {
    for (const cand of this.indexedCandidates(
      this.getRouteIndex(method),
      pathSegs,
    )) {
      let matchedParams: Record<string, string> | null = null;
      if (
        cand.path === path ||
        (cand.path === "/" && (path === "" || path === "/"))
      ) {
        matchedParams = {};
      } else {
        matchedParams = matchSegments(cand.segments, pathSegs);
      }
      if (matchedParams !== null) {
        return {
          handler: cand.handler,
          params: matchedParams,
          routePath: cand.path,
        };
      }
    }
    return null;
  }

  cors(options: CorsOptions = {}): this {
    this.corsOptions = options;
    this.invalidateCorsMethods();
    return this;
  }

  /**
   * Returns `init` with a default Content-Type added when the caller did
   * not set one (matched case-insensitively, any header shape). Plain
   * record / array headers are passed through untouched — the `Response`
   * constructor parses them itself, so no `Headers` object is built. A
   * caller Content-Type always wins. `null` or non-object headers are
   * left to the `Headers` constructor, which rejects them exactly as the
   * old `new Headers(init.headers)` path did (`new Headers(null)` throws
   * TypeError in Bun — it is not treated as empty).
   */
  private static withDefaultContentType(
    init: ResponseInit,
    defaultType: string,
  ): ResponseInit {
    const headers = init.headers;
    if (headers === undefined) {
      return { ...init, headers: { "content-type": defaultType } };
    }
    if (headers instanceof Headers) {
      if (headers.has("content-type")) return init;
      const copy = new Headers(headers);
      copy.set("content-type", defaultType);
      return { ...init, headers: copy };
    }
    if (Array.isArray(headers)) {
      for (const [name] of headers) {
        if (typeof name === "string" && name.toLowerCase() === "content-type")
          return init;
      }
      return {
        ...init,
        headers: [...headers, ["content-type", defaultType] as [string, string]],
      };
    }
    if (typeof headers === "object" && headers !== null) {
      const record = headers as Record<string, string>;
      for (const name of Object.keys(record)) {
        if (name.toLowerCase() === "content-type") return init;
      }
      return { ...init, headers: { ...record, "content-type": defaultType } };
    }
    // null / number / string / ... : reject exactly as before.
    const copy = new Headers(headers as HeadersInit);
    if (!copy.has("content-type")) copy.set("content-type", defaultType);
    return { ...init, headers: copy };
  }

  static json<T>(data: T, init: ResponseInit = {}): Response {
    // Fast path (the common call: no caller headers, no status override):
    // construct bare and set the one header, instead of passing a headers
    // literal — building the Headers object from the literal costs ~570ns
    // (measured), the set ~100ns, for an identical final response.
    // `Response.json()` is not usable here: it emits `application/json`
    // without the `; charset=utf-8` suffix this method guarantees, it
    // overwrites a caller Content-Type, and it throws on `undefined` data.
    if (
      init.headers === undefined &&
      init.status === undefined &&
      init.statusText === undefined
    ) {
      const res = new Response(JSON.stringify(data));
      res.headers.set("content-type", "application/json; charset=utf-8");
      return res;
    }
    return new Response(
      JSON.stringify(data),
      this.withDefaultContentType(init, "application/json; charset=utf-8"),
    );
  }

  static text(data: string, init: ResponseInit = {}): Response {
    // Same fast path as `json`: bare construction + one header set, not a
    // headers literal (~260ns cheaper per response, measured).
    if (
      init.headers === undefined &&
      init.status === undefined &&
      init.statusText === undefined
    ) {
      const res = new Response(data);
      res.headers.set("content-type", "text/plain; charset=utf-8");
      return res;
    }
    return new Response(
      data,
      this.withDefaultContentType(init, "text/plain; charset=utf-8"),
    );
  }

  static stream(body: ReadableStream, init: ResponseInit = {}): Response {
    return new Response(body, init);
  }

  static cookie(
    name: string,
    value: string,
    options: CookieOptions = {},
  ): string {
    const safeName = encodeURIComponent(sanitizeHeaderValue(name));
    const safeValue = encodeURIComponent(sanitizeHeaderValue(value));
    const pathVal = sanitizeHeaderValue(options.path ?? "/");
    let sameSite = options.sameSite ?? "Lax";
    let secure = options.secure ?? false;

    if (sameSite === "None") {
      secure = true;
    }

    let result = `${safeName}=${safeValue}; Path=${pathVal}`;
    if (options.maxAge !== undefined)
      result += `; Max-Age=${Math.floor(options.maxAge)}`;
    if (options.domain)
      result += `; Domain=${sanitizeHeaderValue(options.domain)}`;
    if (options.httpOnly ?? false) result += "; HttpOnly";
    if (secure) result += "; Secure";
    result += `; SameSite=${sameSite}`;

    return result;
  }

  static withCookies(response: Response, cookies: string[]): Response {
    const headers = new Headers(response.headers);
    for (const cookie of cookies) headers.append("Set-Cookie", cookie);

    const isNullBody =
      response.status === 204 ||
      response.status === 304 ||
      response.status === 205;
    return new Response(isNullBody ? null : response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  collectAllMethods(seen?: Set<API<any>>): Set<Method> {
    // Cycle-guard: two routers that mount each other (directly or through a
    // chain) used to recurse here forever — one request against a
    // CORS-enabled router with a mount cycle blew the stack and crashed the
    // process. The visited set breaks the cycle; the first visit wins.
    const visited = seen ?? new Set<API<any>>();
    if (visited.has(this)) return new Set();
    visited.add(this);

    const set = new Set<Method>(this.routes.keys());
    for (const r of this.subRoutes) set.add(r.method);
    for (const m of this.mounts) {
      for (const meth of m.router.collectAllMethods(visited)) set.add(meth);
    }
    return set;
  }

  getAllowedMethodsForPath(
    path: string,
    seen?: Set<API<any>>,
  ): Set<Method> {
    // Same cycle guard collectAllMethods has: an empty-prefix mount
    // cycle recursed here forever (RangeError per request).
    const visited = seen ?? new Set<API<any>>();
    if (visited.has(this)) return new Set();
    visited.add(this);
    const allowed = new Set<Method>();

    /*
     * A handler registered without a path is a catch-all and matches any
     * path, so its methods are allowed everywhere. Restricting them to "/"
     * made an unsupported verb on a real path answer 404 instead of 405 with
     * an Allow header.
     */
    for (const m of this.routes.keys()) allowed.add(m);

    // Split the path once and reuse each pattern's pre-split segments.
    // The scan is indexed by first segment (see indexedCandidates), so
    // 404/405 handling no longer walks the whole route table.
    const pathSegs = segmentsOf(path);
    for (const sub of this.indexedCandidates(
      this.getRouteIndex("ALL"),
      pathSegs,
    )) {
      if (sub.path === path || matchSegments(sub.segments, pathSegs) !== null) {
        allowed.add(sub.method);
      }
    }

    for (const m of this.mounts) {
      const rest = restPath(path, m.prefix);
      if (rest !== null) {
        const childAllowed = m.router.getAllowedMethodsForPath(rest, visited);
        for (const meth of childAllowed) allowed.add(meth);
      }
    }

    if (allowed.has("GET")) {
      allowed.add("HEAD");
    }

    return allowed;
  }

  private applyCors(response: Response, req: Request): Response {
    const options = this.corsOptions ?? {};
    const reqOrigin = req.headers.get("origin");

    let allowOrigin: string | null = null;
    let shouldVaryOrigin = false;

    if (typeof options.origin === "function") {
      if (reqOrigin) {
        const res = options.origin(reqOrigin, req);
        if (typeof res === "string") {
          allowOrigin = res;
        } else if (res === true) {
          allowOrigin = reqOrigin;
        }
        shouldVaryOrigin = true;
      }
    } else if (Array.isArray(options.origin)) {
      if (reqOrigin && options.origin.includes(reqOrigin)) {
        allowOrigin = reqOrigin;
      }
      shouldVaryOrigin = true;
    } else if (typeof options.origin === "string") {
      if (options.origin === "*") {
        if (!options.credentials) {
          allowOrigin = "*";
        }
      } else {
        allowOrigin = options.origin;
        if (reqOrigin) shouldVaryOrigin = true;
      }
    } else if (!options.credentials) {
      allowOrigin = "*";
    }

    // Collect the header writes first, then apply them in place on the
    // response when its headers allow it. The old code built a fresh
    // `Headers` and a fresh `Response` on every CORS response (~2.7µs
    // measured for the re-wrap alone); in-place sets are the same headers
    // on the same response. Responses with immutable headers (e.g. from
    // `fetch`) throw on set, and only those take the re-wrap fallback.
    // The request-independent pairs (methods, configured headers,
    // expose list, max-age) are precomputed once and cached — see
    // corsStaticPairs — so a CORS response allocates only the
    // origin-dependent entries.
    const sets: Array<[string, string]> = [];
    const appends: Array<[string, string]> = [];
    if (allowOrigin) {
      sets.push(["Access-Control-Allow-Origin", allowOrigin]);
      if (options.credentials) {
        sets.push(["Access-Control-Allow-Credentials", "true"]);
      }
      if (shouldVaryOrigin) {
        appends.push(["Vary", "Origin"]);
      }
    }

    // Static pairs keep their original relative order; the echoed
    // request-headers entry slots in right after Allow-Methods, where
    // it sat when every pair was built per request.
    const staticPairs = this.corsStaticPairs();
    sets.push(staticPairs[0]!);
    if (!options.headers) {
      const reqHeaders = req.headers.get("access-control-request-headers");
      if (reqHeaders) sets.push(["Access-Control-Allow-Headers", reqHeaders]);
    }
    for (let i = 1; i < staticPairs.length; i++) sets.push(staticPairs[i]!);

    const applyTo = (headers: Headers): void => {
      for (const [name, value] of sets) headers.set(name, value);
      for (const [name, value] of appends) headers.append(name, value);
    };

    try {
      applyTo(response.headers);
      return response;
    } catch {
      const headers = new Headers(response.headers);
      applyTo(headers);
      const isNullBody =
        response.status === 204 ||
        response.status === 304 ||
        response.status === 205;
      return new Response(isNullBody ? null : response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }
  }

  /**
   * The `Access-Control-Allow-Methods` value when no explicit `methods`
   * list is configured: every method registered anywhere in this router
   * tree, plus OPTIONS and HEAD.
   *
   * `collectAllMethods()` walks the mount tree and builds Sets on every
   * call, and `applyCors` used to call it on every CORS response. The
   * method set only changes when a route is registered or a router is
   * mounted, so it is cached and invalidated there. (A child router that
   * registers a route after this router first served a CORS response does
   * not invalidate the parent — routes are registered before serving in
   * practice, and the same staleness already applies to the route caches.)
   */
  private cachedCorsMethods?: string;
  private cachedCorsStaticPairs?: Array<[string, string]>;

  private corsMethods(): string {
    if (this.corsOptions?.methods) return this.corsOptions.methods.join(", ");
    let methods = this.cachedCorsMethods;
    if (methods === undefined) {
      methods = [...this.collectAllMethods(), "OPTIONS", "HEAD"].join(", ");
      this.cachedCorsMethods = methods;
    }
    return methods;
  }

  /**
   * The request-independent CORS header pairs, in wire order:
   * Allow-Methods, configured Allow-Headers, Expose-Headers, Max-Age.
   * Built once and invalidated wherever the method set is (route
   * registration, mount, cors() reconfiguration), so the joins and
   * String() conversions happen once instead of per response. As with
   * cachedCorsMethods, mutating the options object in place after the
   * first CORS response is not picked up — call cors() again instead.
   */
  private corsStaticPairs(): Array<[string, string]> {
    let pairs = this.cachedCorsStaticPairs;
    if (pairs) return pairs;
    const options = this.corsOptions ?? {};
    pairs = [["Access-Control-Allow-Methods", this.corsMethods()]];
    if (options.headers) {
      pairs.push(["Access-Control-Allow-Headers", options.headers.join(", ")]);
    }
    if (options.exposeHeaders && options.exposeHeaders.length > 0) {
      pairs.push([
        "Access-Control-Expose-Headers",
        options.exposeHeaders.join(", "),
      ]);
    }
    pairs.push(["Access-Control-Max-Age", String(options.maxAge ?? 86400)]);
    this.cachedCorsStaticPairs = pairs;
    return pairs;
  }

  private invalidateCorsMethods(): void {
    this.cachedCorsMethods = undefined;
    this.cachedCorsStaticPairs = undefined;
  }

  /*
   * Sync-propagating error dispatch: a synchronous error handler (or no
   * error handler) answers synchronously; only an async error handler
   * makes this return a promise. Error parity with the old async
   * version: a throwing/rejecting error handler is logged and falls
   * through to the default response, and a mounted router rethrows the
   * original error for its parent to answer.
   */
  private dispatchError(
    error: unknown,
    ctx: Context<TParams>,
    isMounted = false,
  ): Response | Promise<Response> {
    if (this.errorHandler) {
      // A custom handler answering an unrecognized failure still leaves
      // an issue for the dashboard; capture dedupes if this falls
      // through to errorResponse below.
      if (!(error instanceof HttpError) && httpStatusOf(error) === undefined) {
        reportError(error, ctx.req);
      }
      try {
        const result = this.errorHandler(error, ctx);
        if (isThenable(result)) {
          return result.then(
            (res) => res,
            (handlerErr) => {
              (this.errorLog ?? console.error)(
                "Error within custom onError handler:",
                handlerErr,
              );
              return this.errorResponse(error, isMounted, ctx);
            },
          );
        }
        return result;
      } catch (handlerErr) {
        (this.errorLog ?? console.error)(
          "Error within custom onError handler:",
          handlerErr,
        );
      }
    }
    return this.errorResponse(error, isMounted, ctx);
  }

  /** The default error response, when no custom handler answered. */
  private errorResponse(
    error: unknown,
    isMounted: boolean,
    ctx?: Context<TParams>,
  ): Response {
    if (isMounted) throw error;

    if (error instanceof HttpError) {
      return API.json(
        {
          error: error.message,
          ...(error.errorCode ? { errorCode: error.errorCode } : {}),
          ...(error.details ? { details: error.details } : {}),
        },
        { status: error.status },
      );
    }

    const status = httpStatusOf(error);
    if (status !== undefined) {
      const details = (error as { details?: unknown }).details;
      return API.json(
        { error: (error as Error).message, ...(details ? { details } : {}) },
        { status },
      );
    }

    // An unrecognized error is answered with a 500 but never swallowed: a
    // handler failure that reaches nobody's eyes is undebuggable. errorLog
    // decides where the report goes; it does not change the response.
    // The observer sink also gets it: instrument() wrapping this router
    // only sees the finished 500 Response, so without this the dashboard
    // Issues view never populated for the framework's own routing path.
    reportError(error, ctx?.req);
    (this.errorLog ?? console.error)(error);
    return API.json({ error: "Internal Server Error" }, { status: 500 });
  }

  /**
  * Coerces whatever a handler returned into a Response.
  *
  * Handlers were previously required to return a Response, and the return
  * value was passed straight to Bun. A handler that returned a plain object —
  * an easy slip when a route ends in a database insert rather than an
  * `API.json(...)` — produced a **200 with an empty body** and no error
  * anywhere. The request looked successful and the data had vanished.
  *
  * Now:
  *   Response                     passthrough
  *   plain object / array         JSON 200
  *   string / ReadableStream      sent as the body
  *   undefined / null             a 500 naming the route, because a handler
  *                               that returns nothing is a bug and must not
  *                               read as an empty success
  *
  * `where` is a thunk: the route label is only built when the handler
  * actually returned nothing, not on every successful request.
  */
  private coerceResponse(result: unknown, where: () => string): Response {
   if (result instanceof Response) return result;

   if (result === undefined || result === null) {
     throw new HttpError(
       500,
       `Handler for ${where()} returned nothing. Return API.json(...), a Response, or a value to serialise.`,
     );
   }

   if (
     typeof result === "object" &&
     !(result instanceof ReadableStream) &&
     !(result instanceof Blob) &&
     !(result instanceof ArrayBuffer) &&
     !(result instanceof Uint8Array)
   ) {
     return Response.json(result);
   }

   return new Response(result as BodyInit);
  }

  /**
   * Coerce a handler result that may still be in flight: a sync result
   * coerces synchronously (no promise allocated), a thenable chains.
   */
  private coerceResult(
    result: unknown,
    where: () => string,
  ): Response | Promise<Response> {
    if (isThenable(result)) {
      return (result as Promise<unknown>).then((resolved) =>
        this.coerceResponse(resolved, where),
      );
    }
    return this.coerceResponse(result, where);
  }

  /**
   * Dispatch one request. Sync-propagating: when the matched handler
   * (and every middleware around it) answers synchronously, the
   * Response is returned synchronously — no promise chain is allocated
   * for the common case. As soon as any layer returns a promise, the
   * rest of the pipeline chains on it exactly as the old all-async
   * dispatch did, including error routing through dispatchError.
   * Callers that `await` the result see no difference.
   */
  handle(
    req: Request,
    params: TParams = {} as TParams,
    basePath?: string,
    options?: { isMounted?: boolean; storage?: ContextStorage; url?: URL },
  ): Response | Promise<Response> {
    const ctx = new Context<TParams>(req, params, {
      storage: options?.storage ?? this.storage,
      url: options?.url,
    });
    const method = internMethod(req.method);
    // Reuse the URL the Context already parsed in its constructor instead of
    // parsing req.url a second time — one parse per request, not two.
    const url = ctx.url;

    const effectiveBase = basePath ?? (this.declaredPath || undefined);
    const path = stripPrefix(url.pathname, effectiveBase);

    // 1. CORS Preflight
    if (
      method === "OPTIONS" &&
      this.corsOptions &&
      !this.routes.has("OPTIONS")
    ) {
      return this.applyCors(new Response(null, { status: 204 }), req);
    }

    const finish = (response: Response): Response =>
      this.corsOptions ? this.applyCors(response, req) : response;

    // 2. Wrap whole execution pipeline in parent's middleware
    try {
      const result = this.runMiddleware(ctx, (c) =>
        this.dispatchRoute(c, req, method, path, effectiveBase, url, options),
      );
      if (isThenable(result)) {
        return result.then(finish, (error) => {
          const handled = this.dispatchError(error, ctx, options?.isMounted);
          return isThenable(handled) ? handled.then(finish) : finish(handled);
        });
      }
      return finish(result);
    } catch (error) {
      const handled = this.dispatchError(error, ctx, options?.isMounted);
      return isThenable(handled) ? handled.then(finish) : finish(handled);
    }
  }

  /** Route matching proper: root handler, sub-routes, mounts, 404/405. */
  private dispatchRoute(
    c: Context<TParams>,
    req: Request,
    method: Method,
    path: string,
    effectiveBase: string | undefined,
    url: URL,
    options?: { isMounted?: boolean; storage?: ContextStorage; url?: URL },
  ): Response | Promise<Response> {
    // HEAD answers carry the GET handler's status/headers, no body.
    const headAdjust = (res: Response): Response =>
      method === "HEAD" && res.body !== null
        ? new Response(null, {
            status: res.status,
            statusText: res.statusText,
            headers: res.headers,
          })
        : res;
    const coerceHead = (
      result: unknown,
      where: () => string,
    ): Response | Promise<Response> => {
      const coerced = this.coerceResult(result, where);
      // Coerce first: reading `.body` on a plain object is undefined,
      // so the HEAD branch tested vacuously and produced a Response
      // with an undefined status.
      return isThenable(coerced) ? coerced.then(headAdjust) : headAdjust(coerced);
    };

    // A. A handler registered without a path is this router's catch-all.
    //
    // Restricting it to "/" was a silent breaking change: `api.get(fn)`
    // then mounted under a prefix answered 404 for every request that was
    // not the mount root, and existing apps broke with no error at
    // registration time.
    if (this.routes.has(method)) {
      return this.coerceResult(
        this.routes.get(method)!(c),
        () => `${method} ${path}`,
      );
    }

    // B. Check sub-routes. Candidates are pre-filtered by method and
    // pre-sorted by specificity (cached; see getCandidates).
    const candidates = this.getCandidates(method);
    if (candidates.length > 0) {
      // Fast path: O(1) exact-path lookup. The cached hit is the exact
      // winner the scan below would select (same specificity order, same
      // match condition), so middleware, params, HEAD handling, CORS and
      // error dispatch all behave identically.
      const hit = this.getExactCache(method).get(path);
      if (hit) {
        Object.assign(c.params, hit.params);
        return coerceHead(hit.handler(c), () => `${method} ${hit.routePath}`);
      }

      // The request path is split once here, not once per candidate:
      // matchSegments takes the pattern's pre-split segments (stored at
      // registration) and the request's pre-split segments. The scan
      // itself is indexed by first segment (see findSubRoute), so a
      // param match no longer walks the whole route table.
      const pathSegs = segmentsOf(path);
      const matched = this.findSubRoute(method, path, pathSegs);
      if (matched) {
        Object.assign(c.params, matched.params);
        return coerceHead(
          matched.handler(c),
          () => `${method} ${matched.routePath}`,
        );
      }
    }

    // C. Check mounted sub-routers dynamically
    //
    // Prefer a mount that actually declares the requested method. Returning
    // from the first mount that merely had *some* route for the path meant
    // that mounting several routers at the same prefix silently shadowed each
    // other: a router holding `GET /tasks/:id/comments` claimed the path, and
    // a later router's `POST` on the same path was never consulted and
    // answered 405.
    for (const mount of this.mounts) {
      const rest = restPath(path, mount.prefix);
      if (rest === null) continue;

      const allowed = mount.router.getAllowedMethodsForPath(rest);
      if (allowed.size === 0) continue;

      /*
       * Not this verb. Skipping rather than returning leaves the 405 to
       * section E, which unions the methods across *every* mount — so the
       * Allow header lists what the whole application accepts for this path,
       * not just what one router happened to claim first.
       */
      if (!allowed.has(method as Method)) continue;

      const nextBase =
        (effectiveBase ? effectiveBase.replace(/\/$/, "") : "") + mount.prefix;
      try {
        const mounted = mount.router.handle(req, c.params, nextBase, {
          isMounted: true,
          storage: mount.router.storage ?? c.storage,
          url,
        });
        if (isThenable(mounted)) {
          return mounted.catch((err) =>
            this.dispatchError(err, c, options?.isMounted),
          );
        }
        return mounted;
      } catch (err) {
        return this.dispatchError(err, c, options?.isMounted);
      }
    }

    // D. Fallback: Auto-HEAD on root route
    if (
      method === "HEAD" &&
      (path === "/" || path === "") &&
      this.routes.has("GET")
    ) {
      const coerced = this.coerceResult(
        this.routes.get("GET")!(c),
        () => "HEAD " + path,
      );
      const stripBody = (getRes: Response): Response =>
        new Response(null, {
          status: getRes.status,
          statusText: getRes.statusText,
          headers: getRes.headers,
        });
      return isThenable(coerced) ? coerced.then(stripBody) : stripBody(coerced);
    }

    // E. 404 vs 405
    const allowedMethods = this.getAllowedMethodsForPath(path);
    if (allowedMethods.size === 0) {
      return API.json({ error: "Not Found" }, { status: 404 });
    }

    return API.json(
      { error: "Method Not Allowed" },
      { status: 405, headers: { Allow: [...allowedMethods].join(", ") } },
    );
  }

  private runMiddleware(
    ctx: Context<TParams>,
    handler: (ctx: Context<TParams>) => Response | Promise<Response>,
  ): Response | Promise<Response> {
    /*
     * With nothing registered, skip the chain entirely.
     *
     * The dispatch below builds a closure, walks a position counter and adds an await
     * per step. With an empty stack that is all cost and no behaviour: position 0 is
     * already the end, so the only thing the loop does is call the handler. A router
     * with no middleware is the common case, and this is the hottest path in the
     * framework, so it is worth the three lines to skip.
     */
    if (this.middlewareStack.length === 0) {
      return this.coerceResult(handler(ctx), () => "handler");
    }

    let index = -1;

    const dispatch = (position: number): Response | Promise<Response> => {
      if (position <= index) {
        throw new Error("next() called multiple times in one middleware");
      }
      index = position;

      if (position === this.middlewareStack.length) {
        // Coerced here as well: this is the path every middleware-wrapped
        // handler takes, so coercing only at the call sites would miss them.
        return this.coerceResult(handler(ctx), () => "handler");
      }

      const middleware = this.middlewareStack[position]!;

      let advanced = false;
      let downstream: Response | undefined;
      let downstreamSettled = false;

      /*
       * Plain function, not an async one. A synchronous downstream
       * answers synchronously and is recorded settled immediately; an
       * async one records through `.then`, attached before the caller
       * can await the promise, so by the time a middleware that awaited
       * next() resumes, downstreamSettled is already true.
       *
       * A synchronous downstream throw is converted to a rejection:
       * middleware written against the old all-async chain does
       * `next().catch(...)` / `await next()` in try/catch, and a sync
       * throw out of next() would bypass the .catch form. The success
       * path stays synchronous; only the error path allocates.
       */
      const next = (): Response | Promise<Response> => {
        advanced = true;
        let result: Response | Promise<Response>;
        try {
          result = dispatch(position + 1);
        } catch (err) {
          return Promise.reject(err);
        }
        if (isThenable(result)) {
          const p = result as Promise<Response>;
          /*
           * The rejection handler matters: without it, a dispatch that
           * throws (the multiple-next guard) leaves this forked promise
           * rejected and unobserved, which Bun treats as fatal — the
           * guard error would crash the process instead of reaching
           * dispatchError as a 500. The caller still observes the same
           * rejection through `p` itself.
           */
          void p.then(
            (r) => {
              downstream = r;
              downstreamSettled = true;
            },
            () => {},
          );
          return p;
        }
        downstream = result;
        downstreamSettled = true;
        return result;
      };

      const finish = (
        returned: Response | void,
      ): Response | Promise<Response> => {
        /*
         * A middleware that neither answered nor advanced does not get to swallow the
         * request.
         *
         * The guard shape is the common one:
         *
         *   api.use((ctx) => { if (!ctx.req.headers.get("cookie")) throw new HttpError(401); })
         *
         * It throws to deny and returns nothing to allow — and returning nothing used to
         * end the chain, so `handle` resolved to `undefined`, Bun fell back to its
         * default welcome page, and an authenticated request got HTML with a 200. No
         * error anywhere, and the middleware that was supposed to allow the request was
         * the thing that stopped it.
         *
         * So: a middleware that returned nothing and never called `next` continues the
         * chain. Returning a value still short-circuits, which is how a cache answers.
         */
        if (returned === undefined) {
          /*
           * Advanced but returned nothing: `await next()` without `return next()`. Hand
           * back what the rest of the chain produced, which is what the author meant.
           * downstreamSettled (not just advanced) is the test: a middleware that
           * called next() without awaiting it leaves the downstream promise still
           * in flight, and the old code then fell through to the second dispatch
           * below, which hits the multiple-next guard. That fall-through is kept.
           */
          if (advanced && downstreamSettled) return downstream!;

          return dispatch(position + 1);
        }

        return returned;
      };

      const returned = middleware(ctx, next);
      return isThenable(returned)
        ? (returned as Promise<Response | void>).then(finish)
        : finish(returned as Response | void);
    };

    return dispatch(0);
  }
}

// ──────────────────────────────────────────────────────────────────────────
// Route matching and specificity
// ──────────────────────────────────────────────────────────────────────────

/** One sub-route entry, as stored in `API.subRoutes`. */
type SubRouteEntry = {
  method: Method;
  path: string;
  handler: Handler<any>;
  specificity: number;
  segments: string[];
};

/**
 * First-segment index over sub-routes (see `API.getRouteIndex`).
 * Every list inside it preserves the specificity-sorted order of the
 * source list, because entries are pushed in source order.
 */
interface RouteIndex {
  /** Fixed-length patterns: segment count -> literal first segment -> routes. */
  fixed: Map<number, Map<string, SubRouteEntry[]>>;
  /** Fixed-length patterns with a `:param` / `[param]` first segment, by count. */
  paramFirst: Map<number, SubRouteEntry[]>;
  /** Patterns containing a terminal `**` or `[...slug]` (any length). */
  catchAll: SubRouteEntry[];
  /** Zero-segment patterns (`"/"`). */
  root: SubRouteEntry[];
}

/** True when a segment is a catch-all: `**` or `[...name]`. Mirrors matchSegments. */
function isCatchAllSegment(segment: string): boolean {
  return (
    segment === "**" ||
    (segment.startsWith("[...") && segment.endsWith("]"))
  );
}

/** True when a segment captures one path segment: `:name` or `[name]`. Mirrors matchSegments. */
function isParamSegment(segment: string): boolean {
  if (segment.startsWith("[...") && segment.endsWith("]")) return false;
  return (
    (segment.startsWith(":") && segment.length > 1) ||
    (segment.startsWith("[") && segment.endsWith("]"))
  );
}

function buildRouteIndex(routes: SubRouteEntry[]): RouteIndex {
  const index: RouteIndex = {
    fixed: new Map(),
    paramFirst: new Map(),
    catchAll: [],
    root: [],
  };
  for (const route of routes) {
    const segs = route.segments;
    if (segs.length === 0) {
      index.root.push(route);
      continue;
    }
    // A catch-all anywhere in the pattern makes the whole pattern match
    // by prefix, so it cannot be bucketed by count or first segment.
    if (segs.some(isCatchAllSegment)) {
      index.catchAll.push(route);
      continue;
    }
    const first = segs[0]!;
    if (isParamSegment(first)) {
      let list = index.paramFirst.get(segs.length);
      if (!list) {
        list = [];
        index.paramFirst.set(segs.length, list);
      }
      list.push(route);
      continue;
    }
    let byFirst = index.fixed.get(segs.length);
    if (!byFirst) {
      byFirst = new Map();
      index.fixed.set(segs.length, byFirst);
    }
    let list = byFirst.get(first);
    if (!list) {
      list = [];
      byFirst.set(first, list);
    }
    list.push(route);
  }
  return index;
}

/**
 * True when a route pattern contains no parameters or wildcards, so it can
 * only match one exact request path. Mirrors the segment kinds ranked in
 * `specificityOf` (static = 3, param = 2, wildcard = 1).
 */
function isStaticPath(pattern: string): boolean {
  const segments = pattern.split("/").filter(Boolean);
  return segments.every(
    (s) =>
      s !== "**" &&
      !s.startsWith(":") &&
      !(s.startsWith("[") && s.endsWith("]")),
  );
}

/** Shape of a route pattern with parameter names erased, for conflict checks. */
function routeShape(path: string): string {
  return segmentsOf(path)
    .map((seg) =>
      seg.startsWith(":") || (seg.startsWith("[") && seg.endsWith("]"))
        ? ":"
        : seg.startsWith("*") || seg.startsWith("...")
          ? "*"
          : seg,
    )
    .join("/");
}

function specificityOf(pattern: string): number {
  const segments = pattern.split("/").filter(Boolean);

  return segments.reduce((score, segment) => {
    let rank = 3;
    if (
      segment === "**" ||
      (segment.startsWith("[...") && segment.endsWith("]"))
    ) {
      rank = 1;
    } else if (
      segment.startsWith(":") ||
      (segment.startsWith("[") && segment.endsWith("]"))
    ) {
      rank = 2;
    }
    return score * 3 + rank;
  }, 1);
}

/** A route pattern pre-split into segments, computed once at registration. */
function segmentsOf(pattern: string): string[] {
  return pattern.split("/").filter(Boolean);
}

function httpStatusOf(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;

  const candidate =
    (error as { status?: unknown }).status ??
    (error as { statusCode?: unknown }).statusCode;

  if (
    typeof candidate === "number" &&
    Number.isInteger(candidate) &&
    candidate >= 400 &&
    candidate <= 599
  ) {
    return candidate;
  }
  return undefined;
}

function restPath(pathname: string, prefix: string): string | null {
  if (prefix === "") return pathname || "/";
  if (pathname === prefix) return "/";
  if (!pathname.startsWith(prefix + "/")) return null;
  return pathname.slice(prefix.length) || "/";
}

function stripPrefix(pathname: string, prefix: string | undefined): string {
  if (!prefix) return pathname || "/";
  return restPath(pathname, prefix) ?? pathname;
}

function matchPattern(
  pattern: string,
  path: string,
): Record<string, string> | null {
  return matchSegments(segmentsOf(pattern), segmentsOf(path));
}

/**
 * The matching loop proper. Takes pre-split segments on both sides so the
 * request path is split once per request instead of once per candidate
 * pattern, and patterns carry their segments from registration.
 */
function matchSegments(
  pSegs: string[],
  rSegs: string[],
): Record<string, string> | null {
  const params: Record<string, string> = {};

  for (let i = 0; i < pSegs.length; i++) {
    const p = pSegs[i]!;

    if (p === "**" || (p.startsWith("[...") && p.endsWith("]"))) {
      const name = p === "**" ? "wildcard" : p.slice(4, -1);
      const rest = rSegs.slice(i);
      const decodedRest: string[] = [];
      for (const seg of rest) {
        try {
          decodedRest.push(decodeURIComponent(seg));
        } catch {
          return null;
        }
      }
      params[name] = decodedRest.join("/");
      return params;
    }

    if (i >= rSegs.length) return null;
    const r = rSegs[i]!;

    if (p.startsWith(":") && p.length > 1) {
      try {
        params[p.slice(1)] = decodeURIComponent(r);
      } catch {
        return null;
      }
    } else if (p.startsWith("[") && p.endsWith("]")) {
      try {
        params[p.slice(1, -1)] = decodeURIComponent(r);
      } catch {
        return null;
      }
    } else if (p !== r) {
      return null;
    }
  }

  if (rSegs.length > pSegs.length) return null;
  return params;
}

// ──────────────────────────────────────────────────────────────────────────
// Factory functions & Router glue
// ──────────────────────────────────────────────────────────────────────────

/**
 * Factory creating a typed API router instance.
 */
export function createAPI<Path extends string>(
  path: Path,
  options?: APIOptions,
): API<ExtractRouteParams<Path>>;
export function createAPI(options?: APIOptions): API<RouteParams>;
export function createAPI(
  path?: string | APIOptions,
  options?: APIOptions,
): API<any> {
  // One runtime sees both overloads: an object in the path slot means the
  // no-path options form (`createAPI({ errorLog })`).
  const opts = path && typeof path === "object" ? path : options ?? {};
  return new API(typeof path === "string" ? path : "", opts);
}

let fileRouterInstance: any = null;

function getFileRouter() {
  if (
    !fileRouterInstance &&
    typeof Bun !== "undefined" &&
    Bun.FileSystemRouter
  ) {
    try {
      const backendDir = path.resolve(import.meta.dir, "../backend");
      fileRouterInstance = new Bun.FileSystemRouter({
        style: "nextjs",
        dir: backendDir,
      });
    } catch {
      fileRouterInstance = null;
    }
  }
  return fileRouterInstance;
}

/**
 * Reloads a `Bun.FileSystemRouter`, at most once per `intervalMs`.
 *
 * The original intent — pick up a newly added route file without restarting — was
 * implemented as `router.reload()` on *every request*. That costs a directory scan per
 * request, and it is also incorrect under concurrency: `reload()` mutates the route
 * table while `match()` reads it, and the interleaving produced intermittent 500s.
 * Measured on a fresh scaffold: 40 of 100 concurrent requests to a file-routed path
 * failed, while the same handler reached through `/api` was 75/75 clean.
 *
 * State is per-router rather than module-level, and a reload already in flight is not
 * started again, so two concurrent requests cannot race.
 *
 * 500ms is far below the gap a person notices when adding a file, and far above the
 * cost of the scan it replaces.
 */
const reloadState = new WeakMap<object, { last: number; running: boolean }>();

export function throttledReload(router: object | null | undefined, intervalMs = 500): void {
  if (router === null || router === undefined) return;
  const reload = (router as { reload?: () => void }).reload;
  if (typeof reload !== "function") return;

  let state = reloadState.get(router);
  if (!state) {
    state = { last: 0, running: false };
    reloadState.set(router, state);
  }

  const now = Date.now();
  if (state.running || now - state.last < intervalMs) return;

  state.running = true;
  state.last = now;
  try {
    reload.call(router);
  } finally {
    state.running = false;
  }
}

const moduleCache = new Map<string, API<any>>();

/**
 * Sync-propagating like API.handle: a production cache hit with a sync
 * handler answers synchronously; only a module load (first hit, or
 * development's per-request import) returns a promise.
 */
export function routeRequest(req: Request): Response | Promise<Response> {
  const router = getFileRouter();
  if (!router) {
    return API.json(
      { error: "File-system router not initialized" },
      { status: 404 },
    );
  }

  // Hot reload is explicit development only (unset = production-like).
  if (isExplicitDevelopment()) throttledReload(router);

  let match = router.match(req);
  let basePath: string | undefined;

  if (!match) {
    const url = new URL(req.url);
    const altPath = url.pathname.endsWith("/")
      ? url.pathname.slice(0, -1) || "/"
      : url.pathname + "/";
    match = router.match(altPath);

    if (!match) {
      const segments = url.pathname.split("/").filter(Boolean);
      while (segments.length > 0) {
        const parentPath = "/" + segments.join("/");
        const candidateMatch = router.match(parentPath);
        if (candidateMatch) {
          match = candidateMatch;
          basePath = parentPath;
          break;
        }
        segments.pop();
      }
    }
  }

  if (!match) {
    return API.json({ error: "Not Found" }, { status: 404 });
  }

  const dispatch = (api: API<any> | undefined): Response | Promise<Response> => {
    if (!api || typeof api.handle !== "function") {
      return API.json({ error: "Route handler not found" }, { status: 500 });
    }
    return api.handle(req, match.params, basePath);
  };

  const cached = moduleCache.get(match.filePath);
  if (cached && isProductionLike()) return dispatch(cached);

  return (async () => {
    const module = await import(match.filePath);
    const candidate: any = module.default ?? module.api ?? module;
    const api =
      candidate instanceof API
        ? candidate
        : candidate?.default instanceof API
          ? candidate.default
          : typeof candidate?.handle === "function"
            ? candidate
            : candidate?.default;

    if (api && isProductionLike()) {
      moduleCache.set(match.filePath, api);
    }
    return dispatch(api);
  })();
}
