// yatta/main.ts — the server entrypoint.
//
// Every file in yatta/func/ is mounted as an isolated subsystem, so a slow
// handler in one can never block the event loop of another.
import { createRuntime, defineSubsystem } from "yatta.js/runtime";
import routers from "./func/routerHelper";
import api from "./backend/routes";
import { realtime, sseResponse } from "./func/realtime";
import { observer } from "./func/observe";
import { rememberPeerAddress } from "./func/peer";
import crypto from "node:crypto";

const port = Number(process.env.PORT) || 4000;

const runtime = createRuntime({ taskTimeoutMs: 30_000 });
await runtime.start();

// Env subsystems need, named explicitly: only an allowlist crosses the
// tenant boundary, so without this production boot fails (auth cannot
// see AUTH_SECRET/APP_URL). Same list as the framework entrypoint.
const subsystemEnv: Record<string, string> = {};
for (const key of ["NODE_ENV","PORT","STORAGE_SECRET","AUTH_SECRET","DATABASE_URL","DATABASE_PATH","APP_URL","RP_ID","S3_BUCKET","S3_ENDPOINT","AWS_ACCESS_KEY_ID","AWS_SECRET_ACCESS_KEY","CLUSTER_WORKER_ID"]) {
  const value = process.env[key];
  if (value !== undefined) subsystemEnv[key] = value;
}

// Heavy, CPU-bound work goes to the cpu pool; everything else to the io pool.
const subsystems = [
  defineSubsystem({ name: "auth",    entrypoint: new URL("./func/auth.ts", import.meta.url),    workload: "cpu", env: subsystemEnv }),
  defineSubsystem({ name: "jobs",    entrypoint: new URL("./func/jobs.ts", import.meta.url),    workload: "cpu", env: subsystemEnv }),
  defineSubsystem({ name: "db",      entrypoint: new URL("./func/db.ts", import.meta.url),      workload: "io", env: subsystemEnv }),
  defineSubsystem({ name: "cache",   entrypoint: new URL("./func/cache.ts", import.meta.url),   workload: "io", env: subsystemEnv }),
  defineSubsystem({ name: "mail",    entrypoint: new URL("./func/mail.ts", import.meta.url),    workload: "io", env: subsystemEnv }),
  defineSubsystem({ name: "storage", entrypoint: new URL("./func/storage.ts", import.meta.url), workload: "io", env: subsystemEnv }),
  defineSubsystem({ name: "events",  entrypoint: new URL("./func/events.ts", import.meta.url),  workload: "io", env: subsystemEnv }),
  defineSubsystem({ name: "cron",    entrypoint: new URL("./func/cron.ts", import.meta.url),    workload: "io", env: subsystemEnv }),
];

for (const subsystem of subsystems) {
  await runtime.registerSubsystem(subsystem);
}

// Hand the observer the subsystems. After this, every database query, login and
// job execution produces a span without a single call site changing.
observer.attach("db", (await import("./func/db")).db);
observer.attach("auth", (await import("./func/auth")).auth);
observer.attach("jobs", (await import("./func/jobs")).jobs);
observer.attach("cache", (await import("./func/cache")).cache);
observer.attach("storage", (await import("./func/storage")).storage);
observer.attach("mail", (await import("./func/mail")).mailer);
observer.attach("realtime", realtime);

// Install the global handlers and the periodic exporter flush. Without this the
// observer never reports ready and nothing is shipped off-box.
observer.start();

// Wrapping the dispatcher means every app request produces a server span, a
// duration observation and a trace id header — without any per-route work.
// Bun.serve hands the server to fetch(), but the wrapper is built before the
// server exists, so it reads it through this holder.
//
// The observer's own /_yatta/* routes bypass the wrapper (fetch claims them
// first, exactly like the framework entrypoint): a dashboard polling its own
// telemetry every couple of seconds otherwise records itself as app traffic
// and drowns the transactions it exists to show.
let serverRef: unknown;

// One URL parse per request, shared by fetch, the route-name collapse and
// dispatch instead of each parsing req.url again.
const requestUrls = new WeakMap<Request, URL>();

const instrumented = observer.instrument(
  async (request: Request): Promise<Response> =>
    dispatch(request, serverRef, requestUrls.get(request)),
  // Collapse ids to a route pattern so spans aggregate by shape rather than
  // producing one series per concrete URL.
  (request: Request) =>
    (requestUrls.get(request) ?? new URL(request.url)).pathname
      .replace(new RegExp("\\/[0-9a-f-]{16,}", "gi"), "/:id")
      .replace(new RegExp("\\/\\d+", "g"), "/:n"),
);

const server = Bun.serve({
  port,
  reusePort: true,

  // Bun.serve closes a connection idle for ~10s by default, which silently
  // kills the dashboard's SSE stream (/_yatta/api/stream) and the realtime
  // SSE route between heartbeats. 255s is the maximum and comfortably
  // longer than any heartbeat, matching the framework entrypoint.
  idleTimeout: 255,

  fetch(req, srv) {
    serverRef = srv;

    // The peer address exists only here, and auth's per-IP rate limits need it.
    // Recorded before anything else touches the request.
    rememberPeerAddress(req, srv.requestIP(req)?.address);

    const url = new URL(req.url);
    requestUrls.set(req, url);

    // Observer routes are claimed before instrumentation, so dashboard
    // polls and its SSE stream never become app transactions. The token
    // gate inside dispatch still applies to every one of them.
    if (observer.router.matches(url.pathname)) {
      return dispatch(req, srv, url);
    }

    return instrumented(req);
  },

  websocket: realtime.websocket,

  development: process.env.NODE_ENV === "development",

  error(err) {
    console.error("[server:error]", err);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  },
});

/**
 * The real request path. App traffic reaches it through the observer
 * wrapper so every call is traced; the observer's own /_yatta/* routes are
 * handed straight here by fetch, uninstrumented, so the dashboard never
 * records its own polling as app transactions.
 */

// The observe token, hashed once at startup. Compared in constant time below;
// hashing the supplied value to a fixed 32-byte digest avoids leaking the
// expected token's length.
const observeToken = process.env.YATTA_OBSERVE_TOKEN;
const observeTokenHash = observeToken
  ? crypto.createHash("sha256").update(observeToken).digest()
  : null;

function observeTokenMatches(supplied: string): boolean {
  if (!observeTokenHash) return false;
  const suppliedHash = crypto.createHash("sha256").update(supplied).digest();
  return crypto.timingSafeEqual(suppliedHash, observeTokenHash);
}

async function dispatch(
  req: Request,
  srv: unknown,
  parsedUrl?: URL,
): Promise<Response> {
  const url = parsedUrl ?? new URL(req.url);

  // SSE for the realtime engine. The WebSocket side is attached below via
  // Bun.serve's websocket option; SSE is a plain HTTP response, so without
  // this route a scaffolded app had no working event stream at all.
  if (url.pathname === "/realtime/sse") {
    return sseResponse(req);
  }

  // The observer owns everything under /_yatta/ — health, telemetry, the issue
  // queue and the dashboard — so those endpoints work without registering a route.
  // Gated, exactly like the framework's own entrypoint and the scaffold: this
  // copy used to hand every /_yatta request to the router ungated, so in
  // production the telemetry/error/log APIs (and POSTs that purge jobs and
  // clear caches) answered anyone even though the dashboard HTML 404d.
  // Without a token the whole surface 404s outside development; with
  // YATTA_OBSERVE_TOKEN set, production gets the dashboard behind that token
  // (func/observe.ts enables it when a token exists) and this gate demands
  // the token on every request. Open only in development; the 404 body stays
  // generic so it names nothing.
  if (observer.router.matches(url.pathname)) {
    if (process.env.NODE_ENV !== "development" && !observeToken) {
      return Response.json({ error: "Not found" }, { status: 404 });
    }

    if (observeTokenHash) {
      const headerToken = req.headers.get("x-yatta-observe-token");
      const queryToken = url.searchParams.get("token");
      const supplied = headerToken ?? queryToken;

      if (!supplied || !observeTokenMatches(supplied)) {
        return Response.json({ error: "Not authorised" }, { status: 401 });
      }

      if (queryToken && !headerToken) {
        console.warn(
          "[observe] WARNING: Observe token supplied via URL query parameter. " +
            "This exposes the token in server logs, proxies, and browser history. " +
            "Use the x-yatta-observe-token header instead.",
        );
      }
    }

    return (await observer.router.handle(req)) ??
      Response.json({ error: "Not found" }, { status: 404 });
  }

  // Liveness: never touches the runtime, so a busy pool cannot cause a
  // restart loop.
  if (url.pathname === "/healthz") {
    return Response.json({ status: "ok" });
  }

  // Readiness: the fleet is mounted and able to serve.
  if (url.pathname === "/readyz") {
    const topology = runtime.getTopology();
    const ready = topology.totalWorkers > 0;
    return Response.json(
      { status: ready ? "ready" : "degraded", topology, inFlightTasks: runtime.getActiveTaskCount() },
      { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  // Everything under /api comes from yatta/backend/routes.ts, where every
  // feature router is mounted in one place.
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
    return api.handle(req, {});
  }

  // Everything else is file-based: backend/index.ts serves the root path and
  // backend/health.ts serves /health, and so on.
  return routers(req, srv as never);
}

console.log(`✓ Yatta listening on http://localhost:${server.port}`);
console.log(`  routes:  yatta/backend/`);
console.log(`  modules: yatta/func/`);
console.log(`  observe:  http://localhost:${server.port}/_yatta/dashboard`);

// Graceful shutdown: stop accepting connections, drain in-flight work, then
// terminate the worker threads.
let shuttingDown = false;
const shutdown = async () => {
  if (shuttingDown) return;
  shuttingDown = true;

  server.stop(true);
  console.log("[shutdown] draining in-flight tasks...");

  const drained = await runtime.drain(10_000);
  if (!drained) {
    console.warn(
      `[shutdown] drain timed out with ${runtime.getActiveTaskCount()} task(s) in flight — forcing.`,
    );
  }

  await runtime.shutdown();
  console.log("[shutdown] complete.");
  process.exit(0);
};

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
