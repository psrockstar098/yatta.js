/**
 * Handler worker thread: runs the user's fetch handler in parallel
 * with sibling workers against the same Zig server handle. The
 * pending queue, inflight map and epoll loops live in Zig shared
 * memory; each worker polls/dispatches/responds independently, so
 * JS handler CPU scales across cores instead of pinning one thread
 * (the dynamic-lane gap vs Bun.serve's native handler objects).
 *
 * The handler module must export `fetch` (or a default function);
 * it may also export `error`. WebSocket handlers are not supported
 * in this mode: socket events cannot be routed to the worker that
 * opened them, so `server.upgrade()` returns false here.
 *
 * Lifecycle: one "start" message boots the poll loop and answers
 * { ready: true } (or { ready: false, error } — a failed import
 * must never leave a bound port with no poller). A "stop" message
 * ends this worker's poll loop and answers { stopped: true }; the
 * parent owns the shared Zig handle and stops it.
 */
import { pathToFileURL } from "node:url";
import { zigServerSymbols } from "./index";
import { NativeServerImpl } from "./server";

declare const self: Worker;

let impl: NativeServerImpl | null = null;
let starting = false;
let stopped = false;

self.onmessage = async (event: MessageEvent) => {
  const data = event.data as {
    type?: string;
    handle?: string;
    modulePath?: string;
    port?: number;
    hostname?: string;
    tls?: boolean;
    hasCacheRoutes?: boolean;
  };
  if (data?.type === "stop") {
    stopped = true;
    impl?.stopPolling();
    impl = null;
    self.postMessage({ stopped: true });
    return;
  }
  if (stopped) {
    self.postMessage({ stopped: true });
    return;
  }
  // One start only: a second message must not spawn a second
  // poll loop racing the first on the same handle.
  if (starting || impl) return;
  starting = true;
  try {
    const { handle, modulePath, port, hostname } = data;
    if (!handle || !modulePath || port === undefined || !hostname) {
      throw new Error("handler worker start message is missing fields");
    }
    // The parent normally sends a file: URL (server.ts resolves
    // handlerModule against cwd). A bare absolute path — notably a
    // Windows drive path — is not a valid import specifier, so
    // normalize it here; file: URLs and bare package names pass
    // through untouched.
    const specifier =
      modulePath.startsWith("/") || /^[A-Za-z]:[\\/]/.test(modulePath)
        ? pathToFileURL(modulePath).href
        : modulePath;
    const mod = await import(specifier);
    if (stopped) {
      // Stop landed during import: never poll, and answer stopped
      // again so a parent that swapped its message handler while
      // the import was in flight still sees the acknowledgement.
      self.postMessage({ stopped: true });
      return;
    }
    const fetch = mod.fetch ?? mod.default;
    if (typeof fetch !== "function") {
      throw new Error(`handler module ${modulePath} must export fetch`);
    }
    const lib = zigServerSymbols();
    if (!lib) throw new Error("Zig native library unavailable in handler worker");
    // Constructor starts the poll/dispatch loop for this worker.
    // _workerLane carries the parent facts that cannot cross as
    // functions/secrets: TLS (raw lane must stay off, url scheme)
    // and cache routes (classic lane so Zig can store responses).
    impl = new NativeServerImpl(lib, BigInt(handle), port, hostname, {
      fetch,
      error: typeof mod.error === "function" ? mod.error : undefined,
      pointerDispatch: false,
      _workerLane: {
        tls: !!data.tls,
        hasCacheRoutes: !!data.hasCacheRoutes,
        onLoopExit: () => {
          if (!stopped) self.postMessage({ dead: true });
        },
      },
    });
    self.postMessage({ ready: true });
  } catch (err) {
    if (stopped) {
      self.postMessage({ stopped: true });
      return;
    }
    self.postMessage({
      ready: false,
      error: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
    });
  } finally {
    starting = false;
  }
};

self.onerror = (event: ErrorEvent) => {
  // Surface, don't swallow: the parent counts live workers and
  // stops the server when the last poller dies.
  console.error("[handler-worker]", event.message ?? event);
};
