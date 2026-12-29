/**
 * Yatta native — Zig engine + Drak helper, loaded invisibly.
 *
 * The user installs nothing extra: no Zig, no Drak, no compiler.
 * Prebuilt native binaries ship with Yatta under `native/prebuilt/<platform>/`
 * and Bun loads the Zig shared library through `bun:ffi` (dlopen).
 * The Drak pack is a prebuilt native binary helper (Drak emits executables,
 * not shared libraries yet) spoken to over a batch pipe protocol.
 *
 * Same easy API either way: every function here has a pure-JS twin.
 * If the native binary is missing, wrong platform, or ABI-mismatched,
 * Yatta falls back to JS and keeps working. `nativeStatus()` says
 * exactly what loaded and why — no silent magic.
 *
 * Mode: `YATTA_NATIVE=auto` (default) | `off` (JS only) | `required`
 * (throw instead of falling back — for benchmarks and CI proof).
 */

import { existsSync } from "node:fs";
import { createHash, createHmac } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type NativeMode = "auto" | "off" | "required";

export interface NativeStatus {
  mode: NativeMode;
  platform: string;
  zig: { loaded: boolean; abiVersion: number | null; path: string | null; reason: string };
  drak: { available: boolean; path: string | null; reason: string };
}

const EXPECTED_ABI = 1;

function platformKey(): string {
  return `${process.platform}-${process.arch}`;
}

function libFileName(): string {
  if (process.platform === "win32") return "yatta_native.dll";
  if (process.platform === "darwin") return "libyatta_native.dylib";
  return "libyatta_native.so";
}

function drakFileName(): string {
  return process.platform === "win32" ? "yatta_drak.exe" : "yatta_drak";
}

/** Repo/package root: src/native -> ../../ . Also honours YATTA_NATIVE_DIR. */
function prebuiltDir(): string {
  if (process.env.YATTA_NATIVE_DIR) return process.env.YATTA_NATIVE_DIR;
  const here = dirname(fileURLToPath(import.meta.url));
  return join(here, "..", "..", "native", "prebuilt", platformKey());
}

interface ZigLib {
  yatta_abi_version(): number;
  yatta_noop(x: bigint): bigint;
  yatta_sha256(input: Uint8Array, len: bigint, out: Uint8Array): number;
  yatta_sha256_many(data: Uint8Array, lens: Uint32Array, count: bigint, out: Uint8Array): number;
  yatta_hmac_sha256(
    key: Uint8Array,
    keyLen: bigint,
    msg: Uint8Array,
    msgLen: bigint,
    out: Uint8Array,
  ): number;
  yatta_json_count(input: Uint8Array, len: bigint): bigint;
  yatta_vector_scores(
    query: Float32Array,
    vectors: Float32Array,
    dim: bigint,
    count: bigint,
    out: Float32Array,
  ): number;
  yatta_checksum(input: Uint8Array, len: bigint): bigint;
  yatta_beat_pipeline(
    host: Uint8Array,
    hostLen: bigint,
    port: number,
    cmds: Uint8Array,
    cmdsLen: bigint,
    replyLines: bigint,
    out: Uint8Array,
    outCap: bigint,
  ): bigint;
  yatta_https_get(
    url: Uint8Array,
    urlLen: bigint,
    caPem: Uint8Array,
    caLen: bigint,
    out: Uint8Array,
    outCap: bigint,
    statusOut: Uint16Array,
  ): bigint;
  yatta_route_match(r: Uint8Array, rl: bigint, p: Uint8Array, pl: bigint, out: Uint8Array, cap: bigint): bigint;
  yatta_cache_set(k: Uint8Array, kl: bigint, v: Uint8Array, vl: bigint, ttl: bigint, now: bigint): number;
  yatta_cache_get(k: Uint8Array, kl: bigint, now: bigint, out: Uint8Array, cap: bigint): bigint;
  yatta_cache_del(k: Uint8Array, kl: bigint): number;
  yatta_cache_stats(out: Uint8Array, cap: bigint): bigint;
  yatta_job_push(runAt: bigint, p: Uint8Array, pl: bigint): bigint;
  yatta_job_pop_due(now: bigint, out: Uint8Array, cap: bigint, idOut: BigUint64Array): bigint;
  yatta_job_count(): bigint;
  yatta_event_emit(t: Uint8Array, tl: bigint, p: Uint8Array, pl: bigint): bigint;
  yatta_event_poll(since: bigint, out: Uint8Array, cap: bigint): bigint;
  yatta_rate_allow(k: Uint8Array, kl: bigint, cap: number, refill: number, now: bigint): number;
  yatta_breaker_allow(n: Uint8Array, nl: bigint, threshold: number, cooldown: bigint, now: bigint): number;
  yatta_breaker_record(n: Uint8Array, nl: bigint, success: number, threshold: number, now: bigint): number;
  yatta_backoff_ms(attempt: number, base: bigint, cap: bigint, seed: bigint): bigint;
  yatta_metric_inc(n: Uint8Array, nl: bigint, delta: bigint): bigint;
  yatta_metric_get(n: Uint8Array, nl: bigint): bigint;
  yatta_histogram_observe(n: Uint8Array, nl: bigint, value: number): number;
  yatta_histogram_snapshot(n: Uint8Array, nl: bigint, out: Uint8Array, cap: bigint): bigint;
  yatta_http_parse(h: Uint8Array, hl: bigint, out: Uint8Array, cap: bigint): bigint;
  yatta_cache_get_many(k: Uint8Array, kl: bigint, now: bigint, out: Uint8Array, cap: bigint): bigint;
  yatta_cache_set_many(p: Uint8Array, pl: bigint, ttl: bigint, now: bigint): bigint;
  yatta_metric_inc_many(n: Uint8Array, nl: bigint, delta: bigint): bigint;
  yatta_job_push_many(runAt: bigint, p: Uint8Array, pl: bigint): bigint;
  yatta_event_emit_many(l: Uint8Array, ll: bigint): bigint;
  yatta_server_start(
    host: Uint8Array, hostLen: bigint, port: number, workers: number,
    maxBody: bigint, idleMs: number,
    cert: Uint8Array, certLen: bigint, key: Uint8Array, keyLen: bigint,
    reusePort: number, outPort: Uint16Array,
  ): bigint;
  yatta_server_stop(handle: bigint, force: number): number;
  yatta_server_poll(handle: bigint, out: Uint8Array, cap: bigint): bigint;
  yatta_server_poll_wait(handle: bigint, out: Uint8Array, cap: bigint, timeoutMs: number): bigint;
  yatta_server_poll_wait_ptrs(handle: bigint, out: Uint8Array, capDesc: bigint, timeoutMs: number): bigint;
  yatta_server_respond(handle: bigint, data: Uint8Array, len: bigint): bigint;
  yatta_server_chunk(handle: bigint, id: bigint, data: Uint8Array, len: bigint, final: number): number;
  yatta_server_ws_send(handle: bigint, id: bigint, opcode: number, data: Uint8Array, len: bigint): number;
  yatta_server_ws_close(handle: bigint, id: bigint, code: number, reason: Uint8Array, len: bigint): number;
  yatta_server_stats(handle: bigint, out: Uint8Array, cap: bigint): bigint;
  yatta_server_trim(handle: bigint): number;
  yatta_server_set_fast_routes(handle: bigint, data: Uint8Array, len: bigint): bigint;
}

/** Internal: raw Zig symbols (full native pack). */
export function zigSymbols(): ZigLib | null {
  return loadZig(false);
}

export type ZigServerLib = Pick<
  ZigLib,
  | "yatta_abi_version" | "yatta_server_start" | "yatta_server_stop"
  | "yatta_server_poll" | "yatta_server_poll_wait"
  | "yatta_server_poll_wait_ptrs" | "yatta_server_respond"
  | "yatta_server_chunk" | "yatta_server_ws_send"
  | "yatta_server_ws_close" | "yatta_server_stats"
  | "yatta_server_trim" | "yatta_server_set_fast_routes"
>;

/**
 * Internal: server-only Zig symbols. A server process should not
 * pay FFI closure/JIT pages for the cache/jobs/crypto pack it
 * never calls (RSS); the full pack dlopens lazily if another
 * native API is used later in the same process.
 */
export function zigServerSymbols(): ZigServerLib | null {
  return loadZig(true);
}

let zigLib: ZigLib | null = null;
let zigServerLib: ZigServerLib | null = null;
let zigReason = "not attempted";
let zigPath: string | null = null;
let attempted = false;
let attemptedServer = false;

function mode(): NativeMode {
  const raw = (process.env.YATTA_NATIVE ?? "auto").toLowerCase();
  return raw === "off" || raw === "required" ? raw : "auto";
}

function loadZig(serverOnly: true): ZigServerLib | null;
function loadZig(serverOnly: false): ZigLib | null;
function loadZig(serverOnly: boolean): ZigLib | ZigServerLib | null {
  if (!serverOnly && attempted) return zigLib;
  if (serverOnly && zigLib) return zigLib;
  if (serverOnly && attemptedServer) return zigServerLib;
  if (serverOnly) attemptedServer = true;
  else attempted = true;
  if (mode() === "off") {
    zigReason = "YATTA_NATIVE=off";
    return null;
  }
  const path = join(prebuiltDir(), libFileName());
  zigPath = path;
  if (!existsSync(path)) {
    zigReason = `no prebuilt binary for ${platformKey()} at ${path}`;
    if (mode() === "required") throw new Error(`yatta native required: ${zigReason}`);
    return null;
  }
  try {
    // Dynamic require so non-Bun / no-FFI environments still import Yatta.
    const { dlopen, FFIType } = require("bun:ffi");
    const serverDefs = {
    yatta_server_start: {
      args: [FFIType.ptr, FFIType.u64, FFIType.u16, FFIType.u32, FFIType.u64, FFIType.u32, FFIType.ptr, FFIType.u64, FFIType.ptr, FFIType.u64, FFIType.u32, FFIType.ptr],
      returns: FFIType.i64,
    },
    yatta_server_stop: { args: [FFIType.i64, FFIType.u32], returns: FFIType.i32 },
    yatta_server_poll: { args: [FFIType.i64, FFIType.ptr, FFIType.u64], returns: FFIType.i64 },
    yatta_server_poll_wait: { args: [FFIType.i64, FFIType.ptr, FFIType.u64, FFIType.u32], returns: FFIType.i64 },
    yatta_server_poll_wait_ptrs: { args: [FFIType.i64, FFIType.ptr, FFIType.u64, FFIType.u32], returns: FFIType.i64 },
    yatta_server_respond: { args: [FFIType.i64, FFIType.ptr, FFIType.u64], returns: FFIType.i64 },
    yatta_server_chunk: { args: [FFIType.i64, FFIType.u64, FFIType.ptr, FFIType.u64, FFIType.u32], returns: FFIType.i32 },
    yatta_server_ws_send: { args: [FFIType.i64, FFIType.u64, FFIType.u32, FFIType.ptr, FFIType.u64], returns: FFIType.i32 },
    yatta_server_ws_close: { args: [FFIType.i64, FFIType.u64, FFIType.u32, FFIType.ptr, FFIType.u64], returns: FFIType.i32 },
    yatta_server_stats: { args: [FFIType.i64, FFIType.ptr, FFIType.u64], returns: FFIType.i64 },
    yatta_server_trim: { args: [FFIType.i64], returns: FFIType.i32 },
    yatta_server_set_fast_routes: { args: [FFIType.i64, FFIType.ptr, FFIType.u64], returns: FFIType.i64 },
    };
    const { symbols } = dlopen(path, serverOnly ? {
      yatta_abi_version: { args: [], returns: FFIType.u32 },
      ...serverDefs,
    } : {
      yatta_abi_version: { args: [], returns: FFIType.u32 },
      yatta_noop: { args: [FFIType.i64], returns: FFIType.i64 },
      yatta_sha256: { args: [FFIType.ptr, FFIType.u64, FFIType.ptr], returns: FFIType.i32 },
      yatta_sha256_many: { args: [FFIType.ptr, FFIType.ptr, FFIType.u64, FFIType.ptr], returns: FFIType.i32 },
      yatta_hmac_sha256: {
        args: [FFIType.ptr, FFIType.u64, FFIType.ptr, FFIType.u64, FFIType.ptr],
        returns: FFIType.i32,
      },
      yatta_json_count: { args: [FFIType.ptr, FFIType.u64], returns: FFIType.i64 },
      yatta_vector_scores: {
        args: [FFIType.ptr, FFIType.ptr, FFIType.u64, FFIType.u64, FFIType.ptr],
        returns: FFIType.i32,
      },
      yatta_checksum: { args: [FFIType.ptr, FFIType.u64], returns: FFIType.u64 },
      yatta_beat_pipeline: {
        args: [FFIType.ptr, FFIType.u64, FFIType.u16, FFIType.ptr, FFIType.u64, FFIType.u64, FFIType.ptr, FFIType.u64],
        returns: FFIType.i64,
      },
      yatta_https_get: {
        args: [FFIType.ptr, FFIType.u64, FFIType.ptr, FFIType.u64, FFIType.ptr, FFIType.u64, FFIType.ptr],
        returns: FFIType.i64,
      },
      yatta_route_match: { args: [FFIType.ptr, FFIType.u64, FFIType.ptr, FFIType.u64, FFIType.ptr, FFIType.u64], returns: FFIType.i64 },
      yatta_cache_set: { args: [FFIType.ptr, FFIType.u64, FFIType.ptr, FFIType.u64, FFIType.i64, FFIType.i64], returns: FFIType.i32 },
      yatta_cache_get: { args: [FFIType.ptr, FFIType.u64, FFIType.i64, FFIType.ptr, FFIType.u64], returns: FFIType.i64 },
      yatta_cache_del: { args: [FFIType.ptr, FFIType.u64], returns: FFIType.i32 },
      yatta_cache_stats: { args: [FFIType.ptr, FFIType.u64], returns: FFIType.i64 },
      yatta_job_push: { args: [FFIType.i64, FFIType.ptr, FFIType.u64], returns: FFIType.i64 },
      yatta_job_pop_due: { args: [FFIType.i64, FFIType.ptr, FFIType.u64, FFIType.ptr], returns: FFIType.i64 },
      yatta_job_count: { args: [], returns: FFIType.i64 },
      yatta_event_emit: { args: [FFIType.ptr, FFIType.u64, FFIType.ptr, FFIType.u64], returns: FFIType.i64 },
      yatta_event_poll: { args: [FFIType.u64, FFIType.ptr, FFIType.u64], returns: FFIType.i64 },
      yatta_rate_allow: { args: [FFIType.ptr, FFIType.u64, FFIType.f64, FFIType.f64, FFIType.i64], returns: FFIType.i32 },
      yatta_breaker_allow: { args: [FFIType.ptr, FFIType.u64, FFIType.u32, FFIType.i64, FFIType.i64], returns: FFIType.i32 },
      yatta_breaker_record: { args: [FFIType.ptr, FFIType.u64, FFIType.i32, FFIType.u32, FFIType.i64], returns: FFIType.i32 },
      yatta_backoff_ms: { args: [FFIType.u32, FFIType.i64, FFIType.i64, FFIType.u64], returns: FFIType.i64 },
      yatta_metric_inc: { args: [FFIType.ptr, FFIType.u64, FFIType.i64], returns: FFIType.i64 },
      yatta_metric_get: { args: [FFIType.ptr, FFIType.u64], returns: FFIType.i64 },
      yatta_histogram_observe: { args: [FFIType.ptr, FFIType.u64, FFIType.f64], returns: FFIType.i32 },
      yatta_histogram_snapshot: { args: [FFIType.ptr, FFIType.u64, FFIType.ptr, FFIType.u64], returns: FFIType.i64 },
      yatta_http_parse: { args: [FFIType.ptr, FFIType.u64, FFIType.ptr, FFIType.u64], returns: FFIType.i64 },
      yatta_cache_get_many: { args: [FFIType.ptr, FFIType.u64, FFIType.i64, FFIType.ptr, FFIType.u64], returns: FFIType.i64 },
      yatta_cache_set_many: { args: [FFIType.ptr, FFIType.u64, FFIType.i64, FFIType.i64], returns: FFIType.i64 },
      yatta_metric_inc_many: { args: [FFIType.ptr, FFIType.u64, FFIType.i64], returns: FFIType.i64 },
      yatta_job_push_many: { args: [FFIType.i64, FFIType.ptr, FFIType.u64], returns: FFIType.i64 },
      yatta_event_emit_many: { args: [FFIType.ptr, FFIType.u64], returns: FFIType.i64 },
      ...serverDefs,
    });
    const abi = symbols.yatta_abi_version();
    if (abi !== EXPECTED_ABI) {
      zigReason = `ABI mismatch: binary v${abi}, expected v${EXPECTED_ABI}`;
      if (mode() === "required") throw new Error(`yatta native required: ${zigReason}`);
      return null;
    }
    if (serverOnly) {
      zigServerLib = symbols as ZigServerLib;
      zigReason = "loaded";
      return zigServerLib;
    }
    zigLib = symbols as ZigLib;
    zigReason = "loaded";
    return zigLib;
  } catch (err) {
    if (mode() === "required") throw err;
    zigReason = `dlopen failed: ${err instanceof Error ? err.message : String(err)}`;
    return null;
  }
}

/** What loaded, what did not, and why. Safe to call anytime. */
export function nativeStatus(): NativeStatus {
  const lib = loadZig(false);
  const drakPath = join(prebuiltDir(), drakFileName());
  const drakOk = existsSync(drakPath);
  return {
    mode: mode(),
    platform: platformKey(),
    zig: {
      loaded: lib !== null,
      abiVersion: lib ? lib.yatta_abi_version() : null,
      path: zigPath,
      reason: zigReason,
    },
    drak: {
      available: drakOk,
      path: drakOk ? drakPath : null,
      reason: drakOk ? "prebuilt helper present" : `no prebuilt Drak helper for ${platformKey()}`,
    },
  };
}

/** True when the Zig engine is live. */
export function nativeAvailable(): boolean {
  return loadZig(false) !== null;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();
function bytes(data: Uint8Array | string): Uint8Array {
  return typeof data === "string" ? encoder.encode(data) : data;
}

/**
 * SHA-256 digest (32 bytes). Dispatches to the fastest lane:
 * node:crypto uses hardware SHA extensions and beats the Zig FFI
 * call for single hashes (measured); `sha256Many` is the native
 * batch lane for many small hashes in one FFI call.
 */
export function sha256(data: Uint8Array | string): Uint8Array {
  return new Uint8Array(createHash("sha256").update(bytes(data)).digest());
}

/** Batch SHA-256: one native FFI call for many inputs. */
export function sha256Many(items: (Uint8Array | string)[]): Uint8Array[] {
  const lib = loadZig(false);
  if (lib && items.length > 1) {
    const parts = items.map(bytes);
    const total = parts.reduce((n, part) => n + part.length, 0);
    const data = new Uint8Array(total);
    const lens = new Uint32Array(parts.length);
    let offset = 0;
    parts.forEach((part, i) => {
      data.set(part, offset);
      lens[i] = part.length;
      offset += part.length;
    });
    const out = new Uint8Array(parts.length * 32);
    if (lib.yatta_sha256_many(data, lens, BigInt(parts.length), out) === 0) {
      return parts.map((_, i) => out.slice(i * 32, i * 32 + 32));
    }
  }
  return items.map((item) => sha256(item));
}

/** HMAC-SHA256 (32 bytes) — JWT HS256 verify path. */
export function hmacSha256(key: Uint8Array | string, msg: Uint8Array | string): Uint8Array {
  // Same dispatch as sha256: hardware lane wins single calls.
  return new Uint8Array(createHmac("sha256", bytes(key)).update(bytes(msg)).digest());
}

/**
 * Validate JSON and count values without building objects.
 * Returns count >= 0, or -1 when invalid. Native schema-gate fast path;
 * JS twin parses (slower, allocates) — same answer.
 */
export function jsonCount(data: Uint8Array | string): number {
  const input = bytes(data);
  const lib = loadZig(false);
  if (lib) return Number(lib.yatta_json_count(input, BigInt(input.length)));
  return jsonCountJs(input);
}

/**
 * JS twin of the Zig scanner. JSON.parse cannot match it: duplicate
 * object keys collapse into one property ({"a":1,"a":2} counts 3 via
 * parse, 5 via the token scanner), a BOM is accepted, lone \uD800
 * surrogates are accepted, and invalid UTF-8 is lossy-replaced. This
 * iterative token scanner counts exactly what Zig counts — object/
 * array begins, keys, and scalar values — and rejects the same
 * inputs. No recursion, so deep nesting cannot overflow the stack.
 */
function jsonCountJs(input: Uint8Array): number {
  let text: string;
  try {
    // ignoreBOM: keep U+FEFF in the text so it is rejected like Zig
    // rejects it, instead of the decoder silently stripping it.
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(input);
  } catch {
    return -1;
  }
  const n = text.length;
  let i = 0;
  let count = 0;
  const stack: { kind: "obj" | "arr"; keys: Set<string> }[] = [];
  type Mode = "value" | "valueOrEnd" | "keyOrEnd" | "key" | "colon" | "commaOrEnd" | "end";
  let mode: Mode = "value";
  const afterValue = (): void => {
    mode = stack.length > 0 ? "commaOrEnd" : "end";
  };
  const hex4 = (at: number): number => {
    if (at + 4 > n) return -1;
    let value = 0;
    for (let k = 0; k < 4; k++) {
      const c = text.charCodeAt(at + k);
      value <<= 4;
      if (c >= 48 && c <= 57) value |= c - 48;
      else if (c >= 97 && c <= 102) value |= c - 87;
      else if (c >= 65 && c <= 70) value |= c - 55;
      else return -1;
    }
    return value;
  };
  // Scan a string starting at text[i] === '"'; advance past it.
  const scanString = (): boolean => {
    i += 1;
    while (i < n) {
      const c = text[i]!;
      if (c === '"') {
        i += 1;
        return true;
      }
      if (c === "\\") {
        const esc = text[i + 1];
        if (esc === '"' || esc === "\\" || esc === "/" || esc === "b" ||
            esc === "f" || esc === "n" || esc === "r" || esc === "t") {
          i += 2;
        } else if (esc === "u") {
          const code = hex4(i + 2);
          if (code < 0) return false;
          if (code >= 0xd800 && code <= 0xdbff) {
            // High surrogate: Zig requires the low half to follow.
            if (text[i + 6] !== "\\" || text[i + 7] !== "u") return false;
            const low = hex4(i + 8);
            if (low < 0xdc00 || low > 0xdfff) return false;
            i += 12;
          } else if (code >= 0xdc00 && code <= 0xdfff) {
            return false; // lone low surrogate
          } else {
            i += 6;
          }
        } else {
          return false;
        }
      } else if (c < " ") {
        return false; // unescaped control character
      } else {
        i += 1;
      }
    }
    return false; // unterminated
  };
  const scanNumber = (): boolean => {
    if (text[i] === "-") i += 1;
    if (text[i] === "0") {
      i += 1;
    } else if (text[i]! >= "1" && text[i]! <= "9") {
      while (i < n && text[i]! >= "0" && text[i]! <= "9") i += 1;
    } else {
      return false;
    }
    if (text[i] === ".") {
      i += 1;
      if (!(text[i]! >= "0" && text[i]! <= "9")) return false;
      while (i < n && text[i]! >= "0" && text[i]! <= "9") i += 1;
    }
    if (text[i] === "e" || text[i] === "E") {
      i += 1;
      if (text[i] === "+" || text[i] === "-") i += 1;
      if (!(text[i]! >= "0" && text[i]! <= "9")) return false;
      while (i < n && text[i]! >= "0" && text[i]! <= "9") i += 1;
    }
    return true;
  };
  while (true) {
    while (i < n && (text[i] === " " || text[i] === "\t" || text[i] === "\n" || text[i] === "\r")) i += 1;
    if (i >= n) return (mode as Mode) === "end" ? count : -1;
    const c = text[i]!;
    if (mode === "value" || mode === "valueOrEnd") {
      if (c === "]" && mode === "valueOrEnd") {
        i += 1;
        stack.pop();
        afterValue();
      } else if (c === "{") {
        count += 1;
        i += 1;
        stack.push({ kind: "obj", keys: new Set() });
        mode = "keyOrEnd";
      } else if (c === "[") {
        count += 1;
        i += 1;
        stack.push({ kind: "arr", keys: new Set() });
        mode = "valueOrEnd";
      } else if (c === '"') {
        if (!scanString()) return -1;
        count += 1;
        afterValue();
      } else if (c === "t" && text.startsWith("true", i)) {
        i += 4;
        count += 1;
        afterValue();
      } else if (c === "f" && text.startsWith("false", i)) {
        i += 5;
        count += 1;
        afterValue();
      } else if (c === "n" && text.startsWith("null", i)) {
        i += 4;
        count += 1;
        afterValue();
      } else if (c === "-" || (c >= "0" && c <= "9")) {
        if (!scanNumber()) return -1;
        count += 1;
        afterValue();
      } else {
        return -1;
      }
    } else if (mode === "keyOrEnd" || mode === "key") {
      if (c === "}" && mode === "keyOrEnd") {
        i += 1;
        stack.pop();
        afterValue();
      } else if (c === '"') {
        const start = i;
        if (!scanString()) return -1;
        // Duplicate keys reject, decoded ("a" vs "\u0061") — matches Zig.
        const key = JSON.parse(text.slice(start, i)) as string;
        const keys = stack[stack.length - 1]!.keys;
        if (keys.has(key)) return -1;
        keys.add(key);
        count += 1; // keys count as string values — matches Zig
        mode = "colon";
      } else {
        return -1;
      }
    } else if (mode === "colon") {
      if (c !== ":") return -1;
      i += 1;
      mode = "value";
    } else if (mode === "commaOrEnd") {
      const top = stack[stack.length - 1]!;
      if (c === ",") {
        i += 1;
        mode = top.kind === "obj" ? "key" : "value";
      } else if ((c === "}" && top.kind === "obj") || (c === "]" && top.kind === "arr")) {
        i += 1;
        stack.pop();
        afterValue();
      } else {
        return -1;
      }
    } else {
      return -1; // trailing data after the root value
    }
  }
}

/**
 * Cosine scores of `query` against `count` normalized vectors of length
 * `dim`, laid out back-to-back. One native call per search.
 */
export function vectorScores(
  query: Float32Array,
  vectors: Float32Array,
  dim: number,
): Float32Array {
  if (dim <= 0 || query.length < dim) throw new Error("vectorScores: bad dim/query");
  const count = Math.floor(vectors.length / dim);
  const out = new Float32Array(count);
  const lib = loadZig(false);
  if (lib) {
    const rc = lib.yatta_vector_scores(query, vectors, BigInt(dim), BigInt(count), out);
    if (rc === 0) return out;
  }
  let qnorm = 0;
  for (let i = 0; i < dim; i++) qnorm += query[i]! * query[i]!;
  qnorm = Math.sqrt(qnorm);
  if (qnorm === 0) throw new Error("vectorScores: zero query vector");
  for (let row = 0; row < count; row++) {
    let sum = 0;
    const base = row * dim;
    for (let i = 0; i < dim; i++) sum += query[i]! * vectors[base + i]!;
    out[row] = sum / qnorm;
  }
  return out;
}

/** FNV-1a 64 checksum as bigint. Cache keys / dedupe / integrity tags. */
export function checksum(data: Uint8Array | string): bigint {
  const input = bytes(data);
  const lib = loadZig(false);
  if (lib) return lib.yatta_checksum(input, BigInt(input.length));
  let hash = 14695981039346656037n;
  for (const byte of input) {
    hash ^= BigInt(byte);
    hash = (hash * 1099511628211n) & 0xffffffffffffffffn;
  }
  return hash;
}

/**
 * Drak helper: batch checksum through the prebuilt Drak native binary.
 * Protocol: stdin = 0x01 + raw bytes; stdout = decimal FNV-1a 64 + "\n".
 * Returns null when no Drak helper ships for this platform (JS twin:
 * `checksum()` above gives the identical value).
 */
export async function drakChecksum(data: Uint8Array | string): Promise<bigint | null> {
  const path = join(prebuiltDir(), drakFileName());
  if (!existsSync(path)) return null;
  const input = bytes(data);
  const payload = new Uint8Array(input.length + 1);
  payload[0] = 1;
  payload.set(input, 1);
  const proc = Bun.spawn([path], { stdin: payload, stdout: "pipe", stderr: "pipe" });
  const text = await new Response(proc.stdout).text();
  const code = await proc.exited;
  if (code !== 0) return null;
  const value = BigInt(text.trim());
  return value;
}

/**
 * BEAT pipeline through the Zig native client — no beat-js needed.
 * Sends commands (v1 line protocol, same port as v2) pipelined in one
 * FFI call and returns the reply lines. JS fallback uses a Bun socket
 * with the identical wire bytes. No connection pooling: the Zig ABI
 * connects per call and exposes no persistent handle, so JS cannot
 * pool the native lane (that needs a Zig open/pipeline/close ABI);
 * batching many commands into one call is the amortization today.
 *
 * ```ts
 * const replies = await beatPipeline("127.0.0.1", 5555, ["SET k v", "GET k"]);
 * // ["+OK", "$v"]
 * ```
 */
export async function beatPipeline(
  host: string,
  port: number,
  commands: string[],
): Promise<string[]> {
  if (commands.length === 0) return [];
  const payload = encoder.encode(commands.map((c) => c.replace(/\n/g, " ") + "\n").join(""));
  const lib = loadZig(false);
  if (lib) {
    const hostBytes = encoder.encode(host);
    const out = new Uint8Array(1024 * 1024);
    const written = lib.yatta_beat_pipeline(
      hostBytes,
      BigInt(hostBytes.length),
      port,
      payload,
      BigInt(payload.length),
      BigInt(commands.length),
      out,
      BigInt(out.length),
    );
    if (written >= 0n) {
      if (written === 0n) return [];
      return decoder
        .decode(out.subarray(0, Number(written)))
        .replace(/\r?\n$/, "")
        .split("\n")
        .map((line) => line.replace(/\r$/, ""));
    }
    if (mode() === "required") throw new Error(`beatPipeline native failed: ${written}`);
    // -1 bad args / -2 connect failed: nothing was sent, so the JS
    // twin may retry safely. -3 io failed / -4 reply too big: the
    // commands may already have executed (INCR is not idempotent) —
    // replaying them over a second connection would double-apply.
    if (written < -2n) {
      throw new Error(
        `beatPipeline native failed: ${written} (commands may have executed; not replayed)`,
      );
    }
  }
  // JS twin: same wire protocol over a Bun TCP socket.
  return await new Promise<string[]>((resolve, reject) => {
    const dec = new TextDecoder();
    let buffer = "";
    const lines: string[] = [];
    Bun.connect({
      hostname: host,
      port,
      socket: {
        open(socket) {
          socket.write(payload);
        },
        data(socket, data) {
          buffer += dec.decode(data, { stream: true });
          let idx: number;
          while ((idx = buffer.indexOf("\n")) >= 0) {
            lines.push(buffer.slice(0, idx).replace(/\r$/, ""));
            buffer = buffer.slice(idx + 1);
            if (lines.length >= commands.length) {
              socket.end();
              resolve(lines);
              return;
            }
          }
        },
        error(_socket, err) {
          reject(err);
        },
        close() {
          if (lines.length < commands.length)
            reject(new Error(`beatPipeline: connection closed after ${lines.length} replies`));
        },
      },
    }).catch(reject);
  });
}

export interface HttpsResult {
  status: number;
  body: string;
  native: boolean;
}

/**
 * HTTPS GET with TLS in Zig (std.http + TLS 1.3, system CA verified).
 * One FFI call; JS fallback is fetch() with the same result shape.
 * `caPem` REPLACES the system roots in both lanes (Zig seeds its CA
 * bundle with only this PEM; Bun fetch `tls.ca` behaves the same —
 * verified: a public host fails with an unrelated private CA in
 * both). Use it for internal services/tests whose chain roots at
 * that CA; public hosts will not verify while it is set.
 */
export async function httpsGet(url: string, options?: { caPem?: string }): Promise<HttpsResult> {
  const lib = loadZig(false);
  if (lib) {
    const urlBytes = encoder.encode(url);
    const caBytes = options?.caPem ? encoder.encode(options.caPem) : new Uint8Array(0);
    const out = new Uint8Array(4 * 1024 * 1024);
    const statusOut = new Uint16Array(1);
    const rc = lib.yatta_https_get(
      urlBytes,
      BigInt(urlBytes.length),
      caBytes,
      BigInt(caBytes.length),
      out,
      BigInt(out.length),
      statusOut,
    );
    if (rc >= 0n) {
      return {
        status: statusOut[0]!,
        body: decoder.decode(out.subarray(0, Number(rc))),
        native: true,
      };
    }
    if (mode() === "required") throw new Error(`httpsGet native failed: ${rc}`);
  }
  const res = await fetch(url, options?.caPem ? { tls: { ca: options.caPem } } as never : undefined);
  return { status: res.status, body: await res.text(), native: false };
}

// ---------------------------------------------------------------------
// Full lane: routing / cache / jobs / event / reliability /
// observability / HTTP. Native state lives in the Zig library;
// JS twins below keep identical semantics when native is absent.
// BEAT-backed variants (beat*) give the shared multi-process version.
// ---------------------------------------------------------------------

let lastMs = 0;
let lastMsBig = 0n;
const nowMs = (): bigint => {
  const now = Date.now();
  if (now !== lastMs) {
    lastMs = now;
    lastMsBig = BigInt(now);
  }
  return lastMsBig;
};
const encCache = new Map<string, [Uint8Array, bigint]>();
function enc(s: string): Uint8Array {
  return encPair(s)[0];
}
/** Values/payloads/heads may carry secrets: never retain them
 *  in the encode cache. */
function encFresh(s: string): Uint8Array {
  return encoder.encode(s);
}
/** Encoded bytes + cached BigInt length (BigInt() per FFI call adds up). */
function encPair(s: string): [Uint8Array, bigint] {
  let hit = encCache.get(s);
  if (!hit) {
    if (encCache.size > 4096) encCache.clear();
    const encoded = encoder.encode(s);
    hit = [encoded, BigInt(encoded.length)];
    if (s.length <= 256) encCache.set(s, hit);
  }
  return hit;
}
const smallBigints = new Map<number, bigint>();
function big(n: number): bigint {
  let hit = smallBigints.get(n);
  if (hit === undefined) {
    hit = BigInt(n);
    if (smallBigints.size < 1024) smallBigints.set(n, hit);
  }
  return hit;
}
const routeBytesCache = new WeakMap<string[], Uint8Array>();
const out64k = new Uint8Array(64 * 1024);
const out256k = new Uint8Array(256 * 1024);
const out4k = new Uint8Array(4096);
function dec(buf: Uint8Array, len: number): string {
  return decoder.decode(buf.subarray(0, len));
}

/** Match path against route patterns (":param", "*"). First match wins. */
export function routeMatch(
  routes: string[],
  path: string,
): { index: number; params: Record<string, string> } | null {
  const lib = loadZig(false);
  if (lib) {
    let routesBytes = routeBytesCache.get(routes);
    if (!routesBytes) {
      routesBytes = encoder.encode(routes.join("\n"));
      routeBytesCache.set(routes, routesBytes);
    }
    const [pathBytes, pathLen] = encPair(path);
    const out = out4k;
    const index = lib.yatta_route_match(
      routesBytes, big(routesBytes.length),
      pathBytes, pathLen,
      out, big(out.length),
    );
    if (index < 0n) return null;
    const params: Record<string, string> = {};
    const nul = out.indexOf(0);
    for (const line of dec(out, nul === -1 ? out.length : nul).split("\n")) {
      const eq = line.indexOf("=");
      if (eq > 0) params[line.slice(0, eq)] = line.slice(eq + 1);
    }
    return { index: Number(index), params };
  }
  // JS twin
  for (let index = 0; index < routes.length; index++) {
    const patternSegs = routes[index]!.split("/");
    const pathSegs = path.split("/");
    const params: Record<string, string> = {};
    let ok = true;
    for (let i = 0; i < patternSegs.length; i++) {
      const seg = patternSegs[i]!;
      if (seg === "*") {
        const rest = pathSegs.slice(i).join("/");
        if (rest.length > 2048) return null; // native capture bound
        params["*"] = rest;
        return { index, params };
      }
      const actual = pathSegs[i];
      if (actual === undefined) { ok = false; break; }
      if (seg.startsWith(":")) {
        if (!actual) { ok = false; break; }
        params[seg.slice(1)] = actual;
      } else if (seg !== actual) { ok = false; break; }
    }
    if (ok && patternSegs.length === pathSegs.length) return { index, params };
  }
  return null;
}

// JS-twin state (used only when native absent)
const jsCache = new Map<string, { value: string; expires: number }>();
let jsHits = 0, jsMisses = 0;
const jsJobs: { id: number; runAt: number; payload: string }[] = [];
let jsNextJob = 1;
const jsEvents: { seq: number; topic: string; payload: string }[] = [];
let jsNextSeq = 1;
const jsBuckets = new Map<string, { tokens: number; updated: number }>();
const jsBreakers = new Map<string, { failures: number; openedAt: number }>();
const jsCounters = new Map<string, number>();
const jsHistograms = new Map<string, { count: number; sum: number; min: number; max: number }>();

export const nativeCache = {
  set(key: string, value: string, ttlMs = 0): void {
    const lib = loadZig(false);
    if (lib) {
      const k = enc(key), v = encFresh(value);
      const rc = lib.yatta_cache_set(k, BigInt(k.length), v, BigInt(v.length), BigInt(ttlMs), nowMs());
      // -3 cache full (per-shard cap), -2 OOM: the value was NOT
      // stored. Discarding rc made a dropped write look like success.
      if (rc !== 0) {
        throw new Error(
          `nativeCache.set failed: ${rc === -3 ? "cache full" : rc === -2 ? "out of memory" : `native error ${rc}`}`,
        );
      }
      return;
    }
    jsCache.set(key, { value, expires: ttlMs <= 0 ? Infinity : Date.now() + ttlMs });
  },
  get(key: string): string | null {
    const lib = loadZig(false);
    if (lib) {
      const [k, kLen] = encPair(key);
      let out: Uint8Array = out64k;
      let len = lib.yatta_cache_get(k, kLen, nowMs(), out, big(out.length));
      // Grow until it fits (fixed 4MiB retry silently missed
      // larger values).
      while (len === -4n && out.length < 256 * 1024 * 1024) {
        out = new Uint8Array(out.length * 4);
        len = lib.yatta_cache_get(k, kLen, nowMs(), out, big(out.length));
      }
      return len < 0n ? null : dec(out, Number(len));
    }
    const entry = jsCache.get(key);
    if (!entry || Date.now() >= entry.expires) { jsMisses++; return null; }
    jsHits++;
    return entry.value;
  },
  del(key: string): boolean {
    const lib = loadZig(false);
    if (lib) {
      const k = enc(key);
      return lib.yatta_cache_del(k, BigInt(k.length)) === 1;
    }
    return jsCache.delete(key);
  },
  stats(): { hits: number; misses: number; size: number } {
    const lib = loadZig(false);
    if (lib) {
      const out = new Uint8Array(128);
      const len = lib.yatta_cache_stats(out, BigInt(out.length));
      if (len < 0n) return { hits: 0, misses: 0, size: 0 };
      const [hits, misses, size] = dec(out, Number(len)).split(" ").map(Number);
      return { hits: hits!, misses: misses!, size: size! };
    }
    return { hits: jsHits, misses: jsMisses, size: jsCache.size };
  },
};

export const nativeJobs = {
  push(runAtMs: number, payload: string): number {
    const lib = loadZig(false);
    if (lib) {
      const p = encFresh(payload);
      return Number(lib.yatta_job_push(BigInt(runAtMs), p, BigInt(p.length)));
    }
    const id = jsNextJob++;
    jsJobs.push({ id, runAt: runAtMs, payload });
    return id;
  },
  popDue(now = Date.now()): { id: number; payload: string } | null {
    const lib = loadZig(false);
    if (lib) {
      const idOut = new BigUint64Array(1);
      let out: Uint8Array = out64k;
      const nowBig = BigInt(Math.trunc(now));
      let len = lib.yatta_job_pop_due(nowBig, out, big(out.length), idOut);
      // Grow until it fits: a payload past the cap used to block
      // the queue head forever (job stayed, pop returned null).
      while (len === -4n && out.length < 256 * 1024 * 1024) {
        out = new Uint8Array(out.length * 4);
        len = lib.yatta_job_pop_due(nowBig, out, big(out.length), idOut);
      }
      return len < 0n ? null : { id: Number(idOut[0]), payload: dec(out, Number(len)) };
    }
    let best = -1;
    for (let i = 0; i < jsJobs.length; i++) {
      if (jsJobs[i]!.runAt <= now && (best < 0 || jsJobs[i]!.runAt < jsJobs[best]!.runAt)) best = i;
    }
    if (best < 0) return null;
    const [job] = jsJobs.splice(best, 1);
    return { id: job!.id, payload: job!.payload };
  },
  count(): number {
    const lib = loadZig(false);
    return lib ? Number(lib.yatta_job_count()) : jsJobs.length;
  },
};

export const nativeEvents = {
  emit(topic: string, payload: string): number {
    // Poll framing is delimiter-based ("seq topic payload\n"), so a
    // space/newline in the topic or a newline in the payload would
    // silently corrupt every poll that returns this event (truncated
    // topic, phantom NaN-seq rows). Fail loud in both lanes until
    // the wire format is length-prefixed on the Zig side too.
    if (/[ \n]/.test(topic) || payload.includes("\n")) {
      throw new Error(
        "nativeEvents.emit: topic must not contain space/newline and payload must not contain newline (delimiter framing)",
      );
    }
    const lib = loadZig(false);
    if (lib) {
      const t = enc(topic), p = encFresh(payload);
      return Number(lib.yatta_event_emit(t, BigInt(t.length), p, BigInt(p.length)));
    }
    const seq = jsNextSeq++;
    jsEvents.push({ seq, topic, payload });
    while (jsEvents.length > 1024) jsEvents.shift();
    return seq;
  },
  poll(sinceSeq = 0): { seq: number; topic: string; payload: string }[] {
    // Negative/NaN cursors: BigInt(-5) wraps to a huge u64 in the
    // FFI call and polls nothing, while the JS twin returns all.
    const since = Number.isFinite(sinceSeq) ? Math.max(0, Math.trunc(sinceSeq)) : 0;
    const lib = loadZig(false);
    if (lib) {
      let out = out256k;
      let len = lib.yatta_event_poll(BigInt(since), out, BigInt(out.length));
      // -needed retry, bounded: a bigger event can overwrite
      // the ring between retries.
      let retries = 0;
      while (len < 0n && retries < 3 && Number(-len) <= 64 * 1024 * 1024) {
        out = new Uint8Array(Number(-len));
        len = lib.yatta_event_poll(BigInt(since), out, BigInt(out.length));
        retries++;
      }
      if (len <= 0n) return [];
      const events: { seq: number; topic: string; payload: string }[] = [];
      for (const line of dec(out, Number(len)).replace(/\n$/, "").split("\n")) {
        const first = line.indexOf(" ");
        const second = first < 0 ? -1 : line.indexOf(" ", first + 1);
        if (second < 0) continue; // malformed row: never emit NaN seq
        events.push({
          seq: Number(line.slice(0, first)),
          topic: line.slice(first + 1, second),
          payload: line.slice(second + 1),
        });
      }
      return events;
    }
    return jsEvents.filter((e) => e.seq > since);
  },
};

export const reliability = {
  /** Token bucket. True = allowed. */
  rateAllow(key: string, capacity: number, refillPerSec: number): boolean {
    const lib = loadZig(false);
    if (lib) {
      const [k, kLen] = encPair(key);
      return lib.yatta_rate_allow(k, kLen, capacity, refillPerSec, nowMs()) === 1;
    }
    const now = Date.now();
    const bucket = jsBuckets.get(key) ?? { tokens: capacity, updated: now };
    bucket.tokens = Math.min(capacity, bucket.tokens + ((now - bucket.updated) / 1000) * refillPerSec);
    bucket.updated = now;
    jsBuckets.set(key, bucket);
    if (bucket.tokens >= 1) { bucket.tokens -= 1; return true; }
    return false;
  },
  breakerAllow(name: string, threshold = 5, cooldownMs = 30_000): boolean {
    const lib = loadZig(false);
    if (lib) {
      const n = enc(name);
      return lib.yatta_breaker_allow(n, BigInt(n.length), threshold, BigInt(cooldownMs), nowMs()) === 1;
    }
    const breaker = jsBreakers.get(name);
    if (!breaker || breaker.failures < threshold) return true;
    return Date.now() - breaker.openedAt >= cooldownMs;
  },
  breakerRecord(name: string, success: boolean, threshold = 5): number {
    const lib = loadZig(false);
    if (lib) {
      const n = enc(name);
      return lib.yatta_breaker_record(n, BigInt(n.length), success ? 1 : 0, threshold, nowMs());
    }
    const breaker = jsBreakers.get(name) ?? { failures: 0, openedAt: 0 };
    if (success) breaker.failures = 0;
    else {
      breaker.failures += 1;
      if (breaker.failures >= threshold) breaker.openedAt = Date.now();
    }
    jsBreakers.set(name, breaker);
    return breaker.failures;
  },
  backoffMs(attempt: number, baseMs = 100, capMs = 30_000, seed = 1n): number {
    const lib = loadZig(false);
    if (lib) return Number(lib.yatta_backoff_ms(attempt, BigInt(baseMs), BigInt(capMs), seed));
    // Exact JS twin of yatta_backoff_ms, jitter included: the old
    // fallback dropped the deterministic jitter, so retry timing
    // differed by lane (and never exceeded capMs, while Zig adds up
    // to delay/4 on top). Hash is u64 wrapping arithmetic.
    const base = Math.trunc(baseMs);
    const cap = Math.trunc(capMs);
    if (!(base > 0) || !(cap > 0)) return 0;
    const tries = attempt >>> 0; // FFI u32 conversion
    let delay = Math.min(base, cap);
    for (let i = 0; i < tries && delay < cap; i++) delay = Math.min(delay * 2, cap);
    const mask = 0xffffffffffffffffn;
    let x = (BigInt(seed) & mask) ^ ((BigInt(tries) * 0x9e3779b97f4a7c15n) & mask);
    x ^= x >> 33n;
    x = (x * 0xff51afd7ed558ccdn) & mask;
    x ^= x >> 33n;
    const jitterSpan = BigInt(Math.trunc(delay / 4) + 1);
    return delay + Number(x % jitterSpan);
  },
};

// Counter names proven to exist in the native map (see inc).
const knownCounters = new Set<string>();

export const observability = {
  inc(name: string, delta = 1): number {
    const lib = loadZig(false);
    if (lib) {
      const [n, nLen] = encPair(name);
      const result = lib.yatta_metric_inc(n, nLen, big(delta));
      // Zig returns -2 when the counter cannot be created (name cap
      // / OOM) and -1 on bad args — but -2/-1 are also legitimate
      // counter values. For a name not yet proven to exist, verify
      // with a read: a failed create leaves no cell (get reads 0 or
      // the pre-existing value), a real -2 reads back -2.
      if ((result === -2n || result === -1n) && !knownCounters.has(name)) {
        if (lib.yatta_metric_get(n, nLen) !== result) {
          throw new Error(
            `observability.inc failed: ${result === -2n ? "counter limit or out of memory" : "native error -1"}`,
          );
        }
      }
      if (knownCounters.size > 65_536) knownCounters.clear();
      knownCounters.add(name);
      return Number(result);
    }
    const value = (jsCounters.get(name) ?? 0) + delta;
    jsCounters.set(name, value);
    return value;
  },
  get(name: string): number {
    const lib = loadZig(false);
    if (lib) {
      const n = enc(name);
      return Number(lib.yatta_metric_get(n, BigInt(n.length)));
    }
    return jsCounters.get(name) ?? 0;
  },
  observe(name: string, value: number): void {
    // Zig rejects non-finite values; the JS twin used to record
    // NaN/Infinity into sum/min/max. Same answer both lanes.
    if (!Number.isFinite(value)) {
      throw new Error("observability.observe: value must be finite");
    }
    const lib = loadZig(false);
    if (lib) {
      const [n, nLen] = encPair(name);
      const rc = lib.yatta_histogram_observe(n, nLen, value);
      if (rc !== 0) {
        throw new Error(
          `observability.observe failed: ${rc === -2 ? "histogram limit or out of memory" : `native error ${rc}`}`,
        );
      }
      return;
    }
    const h = jsHistograms.get(name) ?? { count: 0, sum: 0, min: value, max: value };
    h.count++; h.sum += value; h.min = Math.min(h.min, value); h.max = Math.max(h.max, value);
    jsHistograms.set(name, h);
  },
  histogram(name: string): { count: number; sum: number; min: number; max: number; avg: number } | null {
    const lib = loadZig(false);
    if (lib) {
      const n = enc(name);
      // Zig formats into a 1600-byte buffer ("{d:.3}" of 1e100 needs
      // >100 chars per field); a 256-byte out made writeOut fail
      // with -4 and this returned null for large-magnitude values.
      const out = new Uint8Array(1600);
      const len = lib.yatta_histogram_snapshot(n, BigInt(n.length), out, BigInt(out.length));
      if (len < 0n) return null;
      const [count, sum, min, max, avg] = dec(out, Number(len)).split(" ").map(Number);
      return { count: count!, sum: sum!, min: min!, max: max!, avg: avg! };
    }
    const h = jsHistograms.get(name);
    return h ? { ...h, avg: h.count ? h.sum / h.count : 0 } : null;
  },
};

/** Parse an HTTP request head in Zig (server hot path) or JS twin. */
export function httpParse(head: string): {
  method: string; path: string; headerCount: number; contentLength: number;
} | null {
  const lib = loadZig(false);
  if (lib) {
    const h = encFresh(head);
    const out = out64k;
    const len = lib.yatta_http_parse(h, BigInt(h.length), out, BigInt(out.length));
    if (len < 0n) return null;
    const [method, path, headerCount, contentLength] = dec(out, Number(len)).replace(/\n$/, "").split("\n");
    return { method: method!, path: path!, headerCount: Number(headerCount), contentLength: Number(contentLength) };
  }
  const lines = head.split(/\r?\n/);
  const parts = (lines[0] ?? "").split(" ");
  if (parts.length !== 3) return null;
  const [method, path, version] = parts;
  if (!method || !path || !/^HTTP\/1\.[0-9]$/.test(version ?? "")) return null;
  let headerCount = 0;
  let contentLength: number | null = null;
  let chunked = false;
  for (const line of lines.slice(1)) {
    if (!line) break;
    const colon = line.indexOf(":");
    if (colon <= 0 || line[0] === " " || line[0] === "\t" || line[colon - 1] === " " || line[colon - 1] === "\t")
      return null;
    headerCount++;
    const name = line.slice(0, colon).toLowerCase();
    if (name === "content-length") {
      const value = line.slice(colon + 1).trim();
      if (!/^[0-9]+$/.test(value)) return null;
      const parsed = Number(value);
      if (!Number.isSafeInteger(parsed)) return null;
      if (contentLength !== null && parsed !== contentLength) return null;
      contentLength = parsed;
    } else if (name === "transfer-encoding") {
      for (const tok of line.slice(colon + 1).split(","))
        if (tok.trim().toLowerCase() === "chunked") chunked = true;
    }
  }
  if (chunked && contentLength !== null) return null;
  return { method, path, headerCount, contentLength: contentLength ?? 0 };
}

// --- BEAT-backed shared lane (multi-process cache/jobs/event/metrics) ---
// Wire values must be printable ASCII without spaces (BEAT v1); payloads
// are base64url-encoded here so any string survives.
function b64(s: string): string {
  return Buffer.from(s, "utf8").toString("base64url");
}
function unb64(s: string): string {
  return Buffer.from(s, "base64url").toString("utf8");
}

export interface BeatAddr { host: string; port: number }

export const beatLane = {
  async cacheSet(addr: BeatAddr, key: string, value: string, ttlSec = 0): Promise<void> {
    const cmds = [`SET yatta:cache:${key} ${b64(value)}`];
    if (ttlSec > 0) cmds.push(`EXPIRE yatta:cache:${key} ${ttlSec}`);
    await beatPipeline(addr.host, addr.port, cmds);
  },
  async cacheGet(addr: BeatAddr, key: string): Promise<string | null> {
    const [reply] = await beatPipeline(addr.host, addr.port, [`GET yatta:cache:${key}`]);
    if (!reply || reply === "$-1") return null;
    return unb64(reply.slice(1));
  },
  async metricInc(addr: BeatAddr, name: string): Promise<number> {
    const [reply] = await beatPipeline(addr.host, addr.port, [`INCR yatta:metric:${name}`]);
    return Number(reply?.slice(1) ?? 0);
  },
  async publish(addr: BeatAddr, channel: string, payload: string): Promise<number> {
    const [reply] = await beatPipeline(addr.host, addr.port, [
      `PUBLISH yatta:event:${channel} ${b64(payload)}`,
    ]);
    return Number(reply?.slice(1) ?? 0);
  },
  /** Push a job; returns its BEAT id. Due-time index kept in BEAT too. */
  async jobPush(addr: BeatAddr, runAtMs: number, payload: string): Promise<number> {
    const [idReply] = await beatPipeline(addr.host, addr.port, ["INCR yatta:job:seq"]);
    const id = Number(idReply?.slice(1) ?? 0);
    await beatPipeline(addr.host, addr.port, [
      `SET yatta:job:${id} ${b64(payload)}`,
      `SET yatta:job:due:${id} ${runAtMs}`,
    ]);
    return id;
  },
};

// --- Batch APIs: one FFI call for many ops. Single tiny ops can be
// faster in JS (FFI overhead); batch is where native wins. ---

export const nativeBatch = {
  cacheGetMany(keys: string[]): (string | null)[] {
    const lib = loadZig(false);
    if (lib) {
      // Length-prefixed wire: empty keys/values and embedded
      // newlines survive; miss is 0xffffffff, never an empty line.
      const encoded = keys.map((k) => encoder.encode(k));
      const total = encoded.reduce((n, k) => n + 4 + k.length, 0);
      const k = new Uint8Array(total);
      const kv = new DataView(k.buffer);
      let koff = 0;
      for (const e of encoded) {
        kv.setUint32(koff, e.length, true);
        k.set(e, koff + 4);
        koff += 4 + e.length;
      }
      let out: Uint8Array = out256k;
      let len = lib.yatta_cache_get_many(k, big(k.length), nowMs(), out, big(out.length));
      if (len === -4n) {
        out = new Uint8Array(8 * 1024 * 1024);
        len = lib.yatta_cache_get_many(k, big(k.length), nowMs(), out, big(out.length));
      }
      if (len >= 0n) {
        const view = new DataView(out.buffer, out.byteOffset, Number(len));
        const result: (string | null)[] = [];
        let off = 0;
        for (let i = 0; i < keys.length; i++) {
          const vlen = view.getUint32(off, true);
          off += 4;
          if (vlen === 0xffffffff) result.push(null);
          else {
            result.push(decoder.decode(out.subarray(off, off + vlen)));
            off += vlen;
          }
        }
        return result;
      }
    }
    return keys.map((key) => nativeCache.get(key));
  },
  cacheSetMany(pairs: [string, string][], ttlMs = 0): number {
    const lib = loadZig(false);
    if (lib) {
      const encoded = pairs.map(([k, v]) => [encoder.encode(k), encoder.encode(v)] as const);
      const total = encoded.reduce((n, [k, v]) => n + 8 + k.length + v.length, 0);
      const p = new Uint8Array(total);
      const pv = new DataView(p.buffer);
      let off = 0;
      for (const [k, v] of encoded) {
        pv.setUint32(off, k.length, true);
        p.set(k, off + 4);
        pv.setUint32(off + 4 + k.length, v.length, true);
        p.set(v, off + 8 + k.length);
        off += 8 + k.length + v.length;
      }
      const rc = lib.yatta_cache_set_many(p, BigInt(p.length), BigInt(ttlMs), nowMs());
      // -3 full / -2 OOM mid-batch: earlier pairs are stored, the
      // rest are not. A negative "count" hid that partial write.
      if (rc < 0n) {
        throw new Error(
          `nativeBatch.cacheSetMany failed: ${rc === -3n ? "cache full" : rc === -2n ? "out of memory" : `native error ${rc}`} (batch may be partially applied)`,
        );
      }
      return Number(rc);
    }
    for (const [k, v] of pairs) nativeCache.set(k, v, ttlMs);
    return pairs.length;
  },
  metricIncMany(names: string[], delta = 1): number {
    // Delimiter framing (names joined by "\n", empty names skipped
    // in Zig): a newline/empty name would silently split or drop.
    // Fail loud in both lanes until length-prefixed on both sides.
    for (const name of names) {
      if (name === "" || name.includes("\n")) {
        throw new Error("nativeBatch.metricIncMany: names must be non-empty without newline (delimiter framing)");
      }
    }
    const lib = loadZig(false);
    if (lib) {
      const n = enc(names.join("\n"));
      const rc = lib.yatta_metric_inc_many(n, BigInt(n.length), BigInt(delta));
      if (rc < 0n) throw new Error(`nativeBatch.metricIncMany failed: native error ${rc} (batch may be partially applied)`);
      return Number(rc);
    }
    for (const name of names) observability.inc(name, delta);
    return names.length;
  },
  jobPushMany(runAtMs: number, payloads: string[]): number {
    // Delimiter framing (payloads joined by "\n", empty payloads
    // skipped in Zig): "one\ntwo" became two jobs and "" vanished,
    // while the JS twin stored both verbatim. Fail loud in both
    // lanes until length-prefixed on both sides. Single
    // nativeJobs.push has no such limit (length passed explicitly).
    for (const payload of payloads) {
      if (payload === "" || payload.includes("\n")) {
        throw new Error("nativeBatch.jobPushMany: payloads must be non-empty without newline (delimiter framing); use nativeJobs.push for those");
      }
    }
    const lib = loadZig(false);
    if (lib) {
      const p = encFresh(payloads.join("\n"));
      const rc = lib.yatta_job_push_many(BigInt(runAtMs), p, BigInt(p.length));
      if (rc < 0n) {
        throw new Error(
          `nativeBatch.jobPushMany failed: ${rc === -3n ? "job queue full" : rc === -2n ? "out of memory" : `native error ${rc}`} (batch may be partially applied)`,
        );
      }
      return Number(rc);
    }
    for (const payload of payloads) nativeJobs.push(runAtMs, payload);
    return payloads.length;
  },
  eventEmitMany(events: [string, string][]): number {
    // Delimiter framing ("topic\tpayload" lines, then poll's
    // "seq topic payload"): tab/space/newline in a topic or newline
    // in a payload shifts fields or drops lines silently. Fail
    // loud in both lanes until length-prefixed on both sides.
    for (const [topic, payload] of events) {
      if (/[ \t\n]/.test(topic) || payload.includes("\n")) {
        throw new Error(
          "nativeBatch.eventEmitMany: topic must not contain space/tab/newline and payload must not contain newline (delimiter framing)",
        );
      }
    }
    const lib = loadZig(false);
    if (lib) {
      const l = encFresh(events.map(([t, p]) => `${t}\t${p}`).join("\n"));
      const rc = lib.yatta_event_emit_many(l, BigInt(l.length));
      // -1 is the legit "no events" answer for an empty batch.
      if (rc < 0n && events.length > 0) {
        throw new Error(`nativeBatch.eventEmitMany failed: native error ${rc} (batch may be partially applied)`);
      }
      return Number(rc);
    }
    let seq = -1;
    for (const [t, p] of events) seq = nativeEvents.emit(t, p);
    return seq;
  },
};

export { nativeServe } from "./server";
export type { NativeServeOptions, NativeServer, NativeWebSocket } from "./server";
