/**
 * Handler worker thread: runs the user's fetch handler in parallel
 * with sibling workers against the same Zig server handle. The
 * pending queue, inflight map and epoll loops live in Zig shared
 * memory; each worker polls/dispatches/responds independently, so
 * JS handler CPU scales across cores instead of pinning one thread
 * (the dynamic-lane gap vs Bun.serve's native handler objects).
 *
 * The handler module must export `fetch` (or a default function).
 * WebSocket handlers are not supported in this mode: socket events
 * cannot be routed to the worker that opened them.
 */
import { zigServerSymbols } from "./index";
import { NativeServerImpl } from "./server";

declare const self: Worker;

self.onmessage = async (event: MessageEvent) => {
  const { handle, modulePath, port, hostname } = event.data as {
    handle: string;
    modulePath: string;
    port: number;
    hostname: string;
  };
  const mod = await import(modulePath);
  const fetch = mod.fetch ?? mod.default;
  if (typeof fetch !== "function") {
    throw new Error(`handler module ${modulePath} must export fetch`);
  }
  const lib = zigServerSymbols();
  if (!lib) throw new Error("Zig native library unavailable in handler worker");
  // Constructor starts the poll/dispatch loop for this worker.
  new NativeServerImpl(lib, BigInt(handle), port, hostname, { fetch, pointerDispatch: false });
  self.postMessage({ ready: true });
};
