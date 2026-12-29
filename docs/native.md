# Yatta Native (Zig + Drak)

Same easy Yatta. Faster engine underneath, more powers on top.
**You install nothing extra** — no Zig, no Drak, no compiler.
Prebuilt native binaries ship with Yatta; Bun loads them for you.

## How it works

```
Your app (JS/TS, unchanged)
        │
Yatta core (Bun) — routing, ORM, auth, jobs, DX
        │  src/native — one loader, JS twin for every function
        ├── Zig shared library  → bun:ffi (dlopen), prebuilt per platform
        └── Drak native binary  → batch pipe protocol, prebuilt
```

- **Zig** compiles to a shared library (`.so` / `.dll` / `.dylib`) with a
  tiny C ABI. Bun calls it through `bun:ffi`. Batch APIs only — one call
  per search/pipeline/request, never per tiny operation.
- **Drak** compiles to a native executable today (Drak has no
  shared-library output yet), so Yatta ships the prebuilt Drak helper
  binary and speaks a batch pipe protocol to it. When Drak gains
  shared-library output, Drak packs move onto the same FFI loader.
  Graphics/AI/world packs are the Drak lane (experimental, next phases).
- **Fallback always works.** Missing binary, wrong platform, ABI
  mismatch → pure-JS twin, same answers, app keeps running.

Binaries live in `native/prebuilt/<platform>/`
(`linux-x64`, `linux-arm64`, `darwin-arm64`, `darwin-x64`, `windows-x64`).
Developers rebuild them with `scripts/build-native.sh` (Zig cross-compiles
every platform from one machine). Users never run that script.

## Use it

```ts
import {
  nativeStatus, sha256, hmacSha256, jsonCount,
  vectorScores, checksum, beatPipeline, httpsGet,
} from "yatta.js/native";

nativeStatus();
// { mode: "auto", platform: "linux-x64",
//   zig:  { loaded: true, abiVersion: 1, ... },
//   drak: { available: true, ... } }

sha256("hello");                       // Uint8Array(32), Zig or JS
hmacSha256(secret, "header.payload");  // JWT HS256 path
jsonCount('{"a":[1,2]}');              // 4 — validate without building objects; -1 = invalid
vectorScores(query, vectors, 384);     // cosine scores, one native call per search
checksum(bigBuffer);                   // FNV-1a 64 bigint

// BEAT native client — no beat-js package needed:
await beatPipeline("127.0.0.1", 5555, ["SET k v", "GET k"]);
// ["+OK", "$v"]

// HTTPS with TLS in Zig (system CA verified; caPem REPLACES system roots):
await httpsGet("https://example.com/");
await httpsGet("https://internal.local/", { caPem: myCaPem });
```

## Control

| Env | Meaning |
|---|---|
| `YATTA_NATIVE=auto` (default) | Native when present, JS fallback otherwise |
| `YATTA_NATIVE=off` | JS twins only (deterministic tests, no-FFI hosts) |
| `YATTA_NATIVE=required` | Throw instead of falling back (CI proof, benchmarks) |
| `YATTA_NATIVE_DIR=/path` | Override where prebuilt binaries are loaded from |

## Full lane: routing, cache, jobs, event, reliability, observability, HTTP

Stateful primitives live in the Zig library (one process, mutex-guarded);
`beatLane` is the shared multi-process version over BEAT. JS twins keep
identical semantics when native is absent.

```ts
import { routeMatch, nativeCache, nativeJobs, nativeEvents,
         reliability, observability, httpParse, beatLane } from "yatta.js/native";

routeMatch(["/users/:id", "/files/*"], "/users/42"); // { index: 0, params: { id: "42" } }
nativeCache.set("k", "v", 60_000); nativeCache.get("k"); nativeCache.stats();
nativeJobs.push(Date.now() + 5_000, "send-email"); nativeJobs.popDue();
nativeEvents.emit("user.created", "u1"); nativeEvents.poll(0);
reliability.rateAllow("ip:1.2.3.4", 100, 10);        // token bucket
reliability.breakerAllow("payments"); reliability.breakerRecord("payments", false);
reliability.backoffMs(attempt);                        // exp backoff + jitter
observability.inc("requests"); observability.observe("latency_ms", 12);
observability.histogram("latency_ms");                 // count/sum/min/max/avg
httpParse("POST /api HTTP/1.1\r\nContent-Length: 42\r\n\r\n");

// Shared across processes via BEAT (native Zig client, no beat-js):
const beat = { host: "127.0.0.1", port: 5555 };
await beatLane.cacheSet(beat, "k", "v", 60);
await beatLane.metricInc(beat, "requests");
await beatLane.publish(beat, "news", "hello");
await beatLane.jobPush(beat, Date.now() + 5_000, "send email");
```

Core Yatta paths (router/cache/jobs/realtime internals) are not rewired
to native yet — this lane is the proven foundation they migrate onto,
one path at a time with benchmarks. Claiming otherwise would be fake.

## What's native today (Phase 0 spike + HTTPS/BEAT + full lane)

| Function | Native | JS twin |
|---|---|---|
| `sha256`, `hmacSha256` | node:crypto hardware lane (fastest single call, measured) | same |
| `sha256Many` | Zig batch, one FFI call for many hashes | per-item node:crypto |
| `jsonCount` | Zig JSON scanner (no allocation of objects) | token scanner, same rejects (duplicate keys, BOM, bad UTF-8) |
| `vectorScores` | Zig SIMD dot products | JS loop |
| `checksum` | Zig FNV-1a; Drak helper proves the Drak lane | JS loop |
| `beatPipeline` | Zig TCP client, BEAT v1 wire protocol (same port as v2) | Bun socket, identical bytes |
| `httpsGet` | Zig `std.http` + TLS 1.3, CA verified | fetch() |
| `routeMatch` | Zig pattern matcher (`:param`, `*`) | JS matcher |
| `nativeCache` | Zig TTL map + hit/miss stats | JS Map |
| `nativeJobs` | Zig delay queue | JS array |
| `nativeEvents` | Zig ring buffer + seq cursor | JS array |
| `reliability` | Zig token bucket / breaker / backoff | JS twins |
| `observability` | Zig counters + histograms | JS twins |
| `httpParse` | Zig request-head parser | JS parser |
| `beatLane` | Zig BEAT client (cache/metric/publish/job) | Bun socket, same wire |

Measured old JS (`YATTA_NATIVE=off`) vs new Zig FFI, same VM, same
workloads (`benchmarks/native-vs-old.ts`, `benchmarks/native-parallel.ts`).
Native wins heavy/scale work; JS wins single tiny in-process ops
(FFI overhead) — that is why batch APIs exist and core paths migrate
only where measured:

- Route match 20k (100 routes): 588ms → ~165ms (3.6x)
- Jobs pop-due 20k: 829ms → ~17ms (binary heap; was O(n²) scan)
- Events emit 20k: 54ms native v1 → ~20ms (fixed ring buffer)
- JSON validate+count 2k×76KiB: 2334ms → ~590ms (4.0x)
- Vector scores 20×(100k×384): 1467ms → ~360ms (SIMD + threads)
- Checksum 200×1MiB: 23439ms → ~350ms (67x)
- SHA-256 2k×64KiB: 788ms native v1 → ~490ms (hardware dispatch)
- Parallel workers (vectors+checksum): 1 worker 5767ms → ~505ms;
  4 workers 5494ms → ~927ms (VM CPU caps scaling)
- Memory RSS after suite: 423MB → ~245MB. CPU total: 31.1s → ~4.0s.
- BEAT pipeline: 1000 SETs in 11.5ms via native client (BEAT-shaped
  server; real beat-zig binary SIGILLs on this VM's current CPU).
- Loses honestly: single tiny cache/metric/event/rate ops — a JS Map
  in-process still beats one FFI call (~2-5x). Use the batch APIs
  (`nativeBatch.*`, `nativeBatch.*`) for many small ops; that is where
  native wins. (`sha256Many` exists too, but on hardware-SHA CPUs
  the per-item hardware lane still wins — measured 21ms vs 33ms/10k.) Per-subsystem locks mean cache traffic no longer
  blocks jobs/events/metrics under concurrency.

## Native HTTP/HTTPS server

Two lanes only: **Yatta** (the app API) and **Yatta Native**
(this server — dynamic JS handlers, safe auto-promotion of
declared-cacheable routes, and explicit zero-JS routes merged
into one best lane; the old separate Native Fast / Native
Auto modes are removed).

The server itself is Zig now. Worker threads accept connections, parse
HTTP/1.1 (keep-alive, pipelining, chunked bodies), terminate TLS 1.3
and speak WebSocket frames; requests batch to your unchanged JS
handlers through FFI and responses batch back. Streaming responses
(SSE, `x-yatta-stream: 1`, declared length over 1MiB) stream chunk by
chunk.

```ts
import { nativeServe } from "yatta.js/native";

const server = nativeServe({
  port: 3000,
  fetch(req, server) {
    if (server.upgrade(req, { data: {} })) return undefined;
    return Response.json({ ok: true, ip: server.requestIP(req)?.address });
  },
  websocket: {
    open(ws) { ws.subscribe("room"); ws.send("welcome"); },
    message(ws, message) { ws.publish("room", message); },
  },
  tls: { cert: certPem, key: keyPem }, // optional HTTPS
});
server.native; // true = Zig server, false = Bun.serve fallback
```

- The app server uses it by default. `YATTA_SERVER=bun` forces
  Bun.serve, `YATTA_SERVER=native-required` refuses the fallback,
  `YATTA_TLS_CERT_FILE` + `YATTA_TLS_KEY_FILE` enable HTTPS,
  `YATTA_NATIVE_WORKERS` sizes the Zig worker pool (default:
  auto, `clamp(availableParallelism, 2, 32)`).
  On Linux, idle keep-alive connections are held by an epoll IO
  thread, not workers — thousands of idle sockets cost no threads
  (verified 2,000 idle connections, all served). TLS and WebSocket
  connections stay worker-bound; macOS/Windows keep the
  thread-per-connection lane for now.
- **Handler-visible parity details.** Request headers keep
  `content-length`, `connection` and `transfer-encoding` (Bun
  parity); an invalid `Host` token (space/`@`/control/delimiters,
  bad port) falls back to the listen authority in `req.url`, and
  a `//...` request-target stays a path, never a host. HEAD on a
  streaming/SSE response cancels the stream and answers with the
  declared `content-length` and no body, so keep-alive framing
  stays aligned. `req.body` access does not consume the body;
  `text()`/`json()`/`arrayBuffer()`/`blob()`/`formData()` reject
  once `bodyUsed`, and `clone()` after a read throws — Fetch
  semantics. Response heads carrying `set-cookie` are never
  retained in the JS head/response caches. Responses flush at
  dispatch-batch end by default (`YATTA_NATIVE_FLUSH_EVERY=N`
  re-enables mid-batch flushing; async completions still flush
  every 32). Idle release is two-stage: caches/buffers drop at
  ~120ms of quiet (`YATTA_NATIVE_IDLE_GC_MS`), the full GC +
  native trim runs at >=2s (`YATTA_NATIVE_IDLE_FULL_GC_MS`).
- TLS 1.3 in Zig: X25519, AES-128-GCM and ChaCha20-Poly1305,
  Ed25519 or ECDSA-P256 certificates, ALPN http/1.1. No 0-RTT, no
  client certs, no session resumption. RSA keys fall back to
  Bun.serve TLS with the reason logged — same handler either way.
- **Zero-JS routes — part of the one Yatta Native lane.** The JS-handler lane
  pays two FFI crossings plus JS `Request`/`Response` construction
  per request; Bun's handler objects are native C++, so Bun won that
  lane. That was architecture, not Zig. Registered fast routes are
  prebuilt response bytes served entirely in Zig (one hash lookup +
  one writev, zero JS per hit):

  ```ts
  nativeServe({
    port: 3000,
    fastRoutes: {
      "GET /health": { json: { ok: true } },
      "GET /": { json: { name: "yatta", version: "1.1.0" } },
    },
    fetch(req) { /* dynamic work, unchanged */ },
  });
  ```

  Exact `METHOD /path` match (query ignored). Use for health
  checks, cached/static JSON, landing payloads — anything whose
  response does not depend on the request. On the Bun.serve
  fallback the same table is checked in JS first.
- **Template routes — handler execution in Zig (opt-in).**
  Pattern keys (`GET /users/:id`, `GET /files/*`) with a
  `template` render per hit entirely in Zig, zero JS:
  `{{params.id}}`, `{{query.q}}`, `{{headers.x-name}}`,
  `{{body}}`, `{{method}}`, `{{path}}`, and `{{json:...}}`
  for JSON-string escaping. Example:
  `"GET /users/:id": { template: '{"id":"{{json:params.id}}"}' }`.
- **Response-cache routes (opt-in).** `cache: { ttlMs,
  varyHeaders }` on any exact/pattern route: first hit runs
  your JS `fetch` handler, the 200 response is stored in Zig
  (key = method + full target incl. query + vary header
  values; bounded 4096 keys per route; Set-Cookie/streaming
  never cached) and hits serve from Zig until TTL expires.
  `server.stats()` reports `cache_hits=`/`cache_misses=`.
  Only opt in routes whose response is safe to reuse.
- **Zero-JS validation, JSON shapes, rate limits (2026-12-29).**
  Fast routes can declare `validate` (params/query/headers/body
  JSON fields: string/number/integer/boolean/uuid, required,
  min/max, enum) and `rateLimit` (token bucket per IP or header);
  Zig rejects with 400/429 before JS, cache, or template work.
  `jsonShape` compiles a JSON object with typed placeholders
  (`"{{params.id:number}}"`, `"{{query.q}}"`) to a Zig-rendered
  template — numbers/booleans unquoted, strings escaped, invalid
  typed values render `null`. Auto-promotion is on by default
  in safe mode: a GET route whose handler declares the response
  cacheable (`Cache-Control: public` and/or positive
  `max-age`/`s-maxage`, no Vary/Set-Cookie/private/no-store)
  promotes to Zig after 3 identical 200s, for at most
  min(max-age, 60s), then expires back to JS. Identical but
  undeclared responses never promote by default — they can
  still depend on tenant/IP/custom headers or logging.
  There is no separate Auto/Fast mode and no aggressive
  promotion: `autoPromote: false` disables auto-promotion,
  and undeclared responses never promote. Complex handlers
  stay JS, unchanged.
  Events/jobs/cache/rate/circuit state already lives in Zig
  (`nativeEvents`, `nativeJobs`, `nativeCache`, `reliability`);
  durable jobs stay on SQLite — BEAT is the shared multi-process
  lane (`beatLane`/`beatPipeline`), not a durability replacement.
- Template/cache big bench (100k c=1000, 100k c=2000, echo
  50k c=500, 3,000 idle held then served; median of 3
  alternating runs, 0 errors, VM noisy): template
  51.6k/41.6k/45.7k rps vs Bun.serve 44.6k/37.6k/36.1k
  (~1.11-1.27x), cache 43.5k/39.5k/44.0k (~0.98-1.22x),
  suite CPU ~3.85s vs Bun 4.44s, RSS ~39-41MB both. The
  arbitrary-JS dynamic lane is unchanged and still loses to
  Bun (~0.84-0.91x); template/cache routes are how a hot
  dynamic route moves past it without leaving Yatta's API.
- Audit hardening (2026-12-28): request items/WebSocket conns
  are refcounted end to end, respond/stop are claim-based and
  idempotent, HTTP heads are strict (version, digits-only
  agreeing Content-Length, no chunked + Content-Length),
  declared body lengths cannot force huge preallocations,
  fast-route echo/template support large custom headers,
  wildcards are trailing-only in fast routes, and
  SO_REUSEPORT is set only when reuse is requested
  (SO_REUSEADDR always). `YATTA_NATIVE_MALLOPT=0` disables
  the native malloc trim tuning if your process sets its own.
- Honest speed (this VM, external client process,
  `benchmarks/native-server-external.ts`, JSON response, 0 errors):
  sequential keep-alive — Bun.serve 13.6k/28.4k/29.1k/28.0k rps at
  c=1/10/100/500; native JS-handler lane 6.9k/19.7k/18.3k/17.0k;
  native fast route 17.9k/30.3k/25.6k/23.1k. Pipelined (depth 20,
  server-ceiling view) — Bun 40.6k/45.4k/51.8k/32.4k; fast route
  45.3k/55.5k/50.0k/46.1k. So: fast route beats Bun at c=1 and
  c=10 sequential, and c=1/10/500 pipelined, near parity c=100
  pipelined; Bun still wins sequential c=100/500 (client-process
  ceiling ~28k rps on this VM) and echo 1KB (dynamic JS lane).
  Server CPU for the 72k suite: Bun 1.6s, fast 2.1s, JS lane 3.5s;
  RSS Bun 43MB, fast 62MB. VM is noisy — treat ratios, not
  absolutes, as the signal. Dynamic handlers still cross FFI;
  moving more of Yatta's own routing/cache into the fast lane is
  the next step, not a claim made today.

## $12-challenge study (top 5 + top Zig, ideas only)

Studied the leaderboard leaders — FicshScript (320k users), Rust
kensac (310k), F# delneg (310k), Mojo oh-meh (304k), HolyPHP
(304k), and the top Zig entry harshitkhandelwal208 (#14, 280k).
All six share: io_uring with direct descriptors + provided
buffers, SQLite B-tree cursor reads bypassing the SQL VM,
group-commit write windows, background PASSIVE WAL checkpoints
(writes never wait for checkpoints), bounded answers per pass
with newest-first + aging under backlog, TCP_DEFER_ACCEPT +
TCP_NODELAY, clamped socket buffers, compact per-connection
state. No code was copied; the ideas were re-implemented for
Yatta's generic shape:

- **Applied:** batched accept drain (one wakeup, one lock, one
  futex wake for the batch), TCP_DEFER_ACCEPT, TCP_NODELAY,
  16 KiB socket-buffer clamp, listen backlog 65535, bounded
  64-answer passes to JS with newest-first under deep backlog
  (>256) and 8s aging promotion, SQLite 64 MiB page cache +
  temp_store=MEMORY + wal_autocheckpoint=0 with a background
  PASSIVE checkpoint every 5s once the WAL passes 8 MiB.
- **Not applied, honestly:** io_uring itself — this VM's seccomp
  returns EPERM for io_uring_setup (stats now report
  `io_uring=0/1` from a runtime probe, so no host is claimed to
  have a ring it cannot create); the epoll lane carries the same
  batching ideas until a ring lane can be proven on a host that
  allows it. SQLite B-tree cursor reads are schema-specific
  (the challenge's feed/posts tables); a generic ORM cannot walk
  cursors for arbitrary user schemas, so Yatta keeps prepared
  statements + the page cache instead of faking it.
- **Big-number bench** (`benchmarks/native-big.ts`, external
  client, 0 errors everywhere; this VM caps processes at 4096
  fds vs the challenge box's 65535, so connection counts are a
  floor). Fairness/zero-copy wave (bounded 4-response quantum
  per worker pick so 32 workers cannot hog 32 sockets while
  ~1,000 wait unread, zero-copy head parse in the read buffer,
  split pending/inflight locks, wake-on-empty enqueue,
  nonblocking accept drain, 128-answer poll passes, reusable
  JS response buffer): 100k requests c=1000 — fast route
  ~27-33k rps p99 ~107-168ms (was 30.6k, p99 860ms), native
  JS lane ~23-24k p99 ~184-190ms (was 22.1k, p99 1058ms),
  Bun.serve ~38-40k p99 ~55-70ms; c=2000 fast ~30-31k,
  native ~23-25k, Bun ~33-35k; echo 1KB 50k c=500 fast
  ~21-24k (was 16.5k), native ~21-22k, Bun ~34.5k; 3,000
  idle keep-alive held 2s then all served (fast/native
  0.17-0.32s, Bun 0.14-0.15s). Suite CPU/RSS: fast ~7.5s/
  69MB, native ~10.3-11.0s/75-79MB, Bun ~4.9s/39MB. Bun
  still wins many-connection throughput, CPU, RSS and p99;
  native p50 is far lower (~0.6ms vs ~18ms at c=1000).
  WORKERS=16 measured faster for fast routes (33k rps,
  63MB) with worse p99; default stays 32 for async-handler
  concurrency. A full epoll/io_uring event loop for the
  plain-HTTP lane is the next architecture step, not a claim
  made today.

- AI-Studio checklist wave (lock contention, false sharing, heap
  churn, bounded queues/backpressure, syscall copies, logging/
  metrics, O(N) scans): RCU fast routes, 16-shard inflight,
  cache-line-padded mutexes/atomics, batched served counter,
  atomic metric cells, bounded Item pool, retained pending/idle
  list capacity, zero-copy buffered body, inline conn buffer,
  stack TLS records, every queue hard-bounded with `rejected=`
  overflow counting in stats (stream chunks return -4 and JS
  pauses), writev chunk/WS/error frames, listen-socket options
  inherited by accepts, conn ring queue, O(1) idle removal,
  deadline-gated idle expiry, rate-limited JS error logging.
  Big bench, two runs, 0 errors: fast 31.5-32.1k rps at c=1000
  (same-session baseline 29.4k), 30.4-30.6k at c=2000 (27.9k),
  echo 20.9-23.1k, CPU 7.4-7.7s (8.1s), 3,000 idle served in
  0.18-0.20s; native JS lane 22.6-23.9k/22.3-23.4k, echo
  20.1-21.9k, CPU ~10.8s (11.2s); Bun.serve 39.8k/35.6k, echo
  38.8k, CPU 4.8s. RSS measured higher (~80-90MB vs 69-80MB
  baseline; pool/spare retention plus VM noise) and Bun still
  wins throughput/CPU/RSS/p99 at many connections. Native p50
  stays ~0.6ms vs Bun ~18ms at c=1000.

- **Epoll event-loop wave (the architecture fix, round two).**
  Worker-per-connection lost to Bun's single native event loop at
  many connections, so on Linux plain HTTP now runs on epoll
  loops (count scales with CPUs, `YATTA_NATIVE_LOOPS` overrides):
  accept (EPOLLEXCLUSIVE), read, parse and fast-route write all
  inline in the loop — no queue, no fairness quantum, no thread
  wakeup per request. Dynamic requests enqueue to JS with batch
  accumulation (poll waits up to 300µs to fill a 64-item batch;
  that alone cut poll/dispatch/flush cycles ~5x), responses batch
  back with one eventfd wake per loop, streaming pumps from the
  loop, and WebSocket-upgrade/chunked/TLS connections hand off to
  the worker lane (workers now spawn lazily, only when handoffs
  need them). Item head/body/response copies reuse retained pool
  buffers (zero steady-state malloc), the allocator is libc
  malloc with periodic `malloc_trim`, and the JS loop GCs when
  idle after bursts. Fast routes gained `echo: true` (reflect
  the request body entirely in Zig — webhook/echo endpoints).
  `handlerWorkers` + `handlerModule` run the fetch handler in
  parallel worker threads sharing the Zig queue (no WebSocket
  handlers in that mode; on this 4-core VM it does not help —
  client+loop+workers oversubscribe — it is for bigger hosts).
  The handler module exports `fetch` (and optionally `error`);
  relative `handlerModule` paths resolve against the process
  cwd and are checked before binding. `await server.ready`
  resolves once every worker is live and rejects if one fails
  to start. A worker that was live and dies is respawned with
  exponential backoff (100ms doubling, 5s cap, 8 consecutive
  short-lived deaths per slot max); a worker that never became
  ready keeps the fail-fast behaviour. `server.upgrade()` returns false and
  `server.publish()` throws in this mode — socket events cannot
  route back to the opening worker.
- **Multi-process scale-out (`reusePort: true`).** Run N
  processes on the same port, each with `reusePort: true`; the
  kernel load-balances new connections across them. Every
  process must opt in before binding. There is no stickiness
  and no shared state: cache, metrics, rate buckets and
  WebSocket topics are per-process, so design for that (or put
  shared state in BEAT/Redis).
  Big bench (`benchmarks/native-big.ts`: 100k requests c=1000,
  100k c=2000, echo 1KB 50k c=500, 3,000 idle held then served;
  median of 3 runs, 0 errors everywhere): fast lane (static +
  echo fast routes) 40.4k rps c=1000 p50 17.4ms p99 55.3ms,
  36.3k c=2000 p99 85.9ms, echo 38.3k p99 44.8ms, idle served
  0.15s, suite CPU 4.43s, RSS 37.9MB; native dynamic JS lane
  32.6k/31.7k, echo 29.2k, idle 0.15s, CPU 6.59s, RSS 57.8MB;
  Bun.serve 37.1k/35.7k, echo 38.4k, idle 0.11s, CPU 4.81s,
  RSS 39.3MB. Honest score: the fast lane now beats Bun on
  throughput (1.09x c=1000, 1.02x c=2000), p50, p99, CPU and
  RSS, matches echo throughput, and loses idle-serve time;
  the dynamic JS-handler lane still loses to Bun's native
  handler objects (~0.88x throughput, more CPU/RSS) — that gap
  is named, not hidden, and handlerWorkers is the scale-out
  path on bigger hosts.

- **Dynamic-lane iteration wave (2026-12-28).** Slot-array
  inflight table (id = gen<<32|slot, lock-free get; was 16-shard
  hashmap with 3 hash+lock pairs per request), poll-batch dedupe
  (repeated head/target/peer omitted within a batch), zero-copy
  head/body slices into the conn read buffer (loop does not read
  while a response waits), loop-local pending batch (one lock +
  wake per epoll iteration), batched done-queue/item
  acquire/release, no futex wake for loop-lane responses (strace
  showed 118k futex/100k requests), batch window 300µs→100µs,
  manual response-head build, cached Headers instance/URL/head
  bytes in JS, `headers.count` single-header fast path, peer IP
  without WeakMap. Measured and reverted: direct-write from the
  JS thread for loop connections (moved sendmsg onto the
  bottleneck thread, lost throughput/CPU). Big bench, median of
  3 alternating runs, 0 errors: dynamic lane 30.1k rps c=1000,
  29.3k c=2000, echo 27.8k, idle 3,000 served 0.18s, CPU 6.72s,
  RSS 64.7MB; Bun.serve 35.9k/32.3k/32.8k, idle 0.15s, CPU
  5.23s, RSS 39.8MB; fast lane 37.5k/33.2k/34.5k, CPU 4.80s,
  RSS 38.4MB. Honest score: dynamic lane improved from
  28.2k/28.3k/27.3k (CPU 7.24s) to ~0.84-0.91x of Bun, but
  Bun still wins dynamic throughput/CPU/RSS/p99 — its handler
  objects are native C++ in one thread, ours cross FFI with JS
  Request/Response construction plus a Zig loop thread. The
  fast lane beats Bun on every measured axis. 1-2x on the
  arbitrary-JS dynamic lane is not claimed; handler execution
  in Zig shipped as opt-in template/cache routes (above,
  ~0.98-1.27x of Bun on the big bench).

- **Single-thread + light Request + raw response wave
  (2026-12-28).** The JS thread now drives the Zig epoll loop
  itself on Linux plain HTTP (default; `singleThread: false`
  restores loop threads, `handlerWorkers` forces loop threads),
  so there is no loop thread/eventfd/futex hop and responses
  write inline from the JS buffer. Handlers receive a light
  Request twin (`instanceof Request` holds; Headers copy only
  on first access; body copy deferred if unread at batch end;
  `clone()` for `fetch()` forwarding). JS prebuilds raw
  head+body responses (repeated identical responses copy cached
  bytes) and Zig does one `write()`; TLS/cache lanes keep the
  split path. Big bench median-of-3 alternating, 0 errors:
  dynamic 36.5k/32.3k rps c=1000/2000, echo 32.4k, CPU 5.41s,
  RSS ~55MB; Bun.serve 35.7k/33.1k/34.9k, CPU 5.21s, RSS
  ~42MB. Honest score: ~0.93-1.02x throughput (up from
  ~0.84-0.91x), still losing CPU/RSS/p99/idle-serve. 1-2x in
  all on the arbitrary-JS dynamic lane is not claimed.
- **Dynamic micro-hop wave (2026-12-28).** Sync batches skip
  the two microtask hops (tracked async-pending count) and the
  redundant flush microtask during dispatch; duplicate
  TCP_NODELAY setsockopt removed on accept. Big bench median
  of 3 alternating, 0 errors: dynamic 35.2k/33.4k rps
  c=1000/2000, echo 34.0k, idle 0.14s, CPU 5.24s, RSS ~54MB;
  Bun.serve 38.2k/35.2k/35.4k, idle 0.10-0.14s, CPU 4.99s,
  RSS ~41MB. Honest score: ~0.92-0.96x throughput, still
  losing CPU/RSS/p99. 1-2x in all on the arbitrary-JS dynamic
  lane is not claimed; template/cache/fast lanes win.

- **Pointer-dispatch prototype (2026-12-28, opt-in).**
  `pointerDispatch: true` (or `YATTA_NATIVE_POINTER_DISPATCH=1`;
  ignored with `handlerWorkers`) makes Zig write fixed 96-byte
  descriptors pointing at method/target/peer/head/body slices
  instead of copying payloads into the serialized poll buffer;
  JS views non-deduped slices in place via Bun FFI
  `toArrayBuffer`, WS items are held until the next poll, and
  unread bodies still copy at batch end. Big bench, median of
  5 alternating rounds, 0 errors: pointer 43.9k/40.3k rps
  c=1000/2000, echo 35.9k, idle 0.13s, CPU 4.64s, RSS ~56MB;
  serialized dynamic 44.6k/39.5k, echo 39.7k, idle 0.12s, CPU
  4.54s, RSS ~55MB; Bun.serve 45.5k/39.5k, echo 36.7k, idle
  0.13s, CPU 4.48s, RSS ~42MB. Honest score: pointer dispatch
  is parity on GET/c=2000 but loses echo (~0.90x serialized),
  CPU, RSS and p99 — view creation costs more than the memcpy
  it removes at these sizes, so it stays opt-in and the
  serialized lane remains default. 1-2x in all on the
  arbitrary-JS dynamic lane is not claimed.

Aligned batch records (2026-12-28 loop): poll records carry a
32-byte header and response records are padded to 4-byte
alignment, so the JS dispatch/finish path uses `Uint32Array`
slots instead of `DataView` field calls. Under a heavily
loaded VM the dynamic lane measured ~0.93-1.01x of Bun.serve
throughput on the big bench, still losing CPU and RSS; the
1-2x-in-all dynamic goal is not claimed.

- **Finish/flush/RSS wave (2026-12-28).** Profile showed the
  flush FFI call (Zig respond: inline write + resume) at ~3.5s
  of the big-bench suite and finish (JS response build) ~1.8s.
  Changes: glibc `mallopt` arena cap (2) + 64KiB trim/mmap
  thresholds at server start, periodic `malloc_trim` no longer
  gated on connection count (it never ran with 3,000 idle
  connections open), retained item pool 384→192 and release
  batch 256→128, per-connection inline read buffer 1024→512B,
  raw flush via `send(MSG_NOSIGNAL|MSG_DONTWAIT)` on Linux,
  pointer-dispatch descriptor buffer allocated only when that
  lane is on, idle JS GC thresholds lowered and poll/response
  buffers shrink to 32KiB, cached flush length. Big bench, two
  alternating runs, 0 errors: dynamic 35.5k/36.2k rps c=1000,
  33.2k/36.4k c=2000, echo 33.3k/33.8k, idle 3,000 served
  0.10-0.11s, CPU 5.25/5.11s, RSS 54.1/52.5MB; Bun.serve
  36.6k/35.7k, 34.7k/30.4k, echo 33.0k/35.5k, idle
  0.12-0.14s, CPU 5.10/5.29s, RSS ~42MB. Honest score:
  throughput and CPU are now roughly parity (~0.95-1.02x,
  VM-noisy), p99 still loses, RSS still loses by ~11MB
  (anon heap + per-connection state vs Bun's native objects;
  smaps: ~14.5MB anon + ~30.6MB file vs Bun ~7.9 + ~27.1).
  1-2x in all on the arbitrary-JS dynamic lane is NOT
  claimed; template/cache/fast lanes remain the winners.

- **RSS/p99 loop wave (2026-12-28).** Smaps breakdown first:
  native idle RSS already +6MB vs Bun (more Bun binary pages
  touched, JSC heap arena, extra JIT/GC helper threads), after
  load anon 23.6MB vs 16.4MB, idle GC returns it to ~16MB vs
  7.5MB (live JS heap only ~1.9MB; the rest is JSC arena/code
  cache, glibc conn/item heap, file pages). Changes: FIFO
  pending order — the newest-first reorder under deep backlog
  starved old items across bounded polls and landed in p99;
  poll batch cap = accumulation target, default 256→128;
  mid-batch flush every 16 sync responses (serialized lane;
  `YATTA_NATIVE_FLUSH_EVERY`, pointer lane keeps batch-end);
  minor-GC cadence tunable (`YATTA_NATIVE_GC_BATCHES`, sweep
  showed no clear RSS/p99 effect, default kept); idle GC gate
  2s→1s so a 2s idle hold cannot miss the GC window;
  `malloc_trim` only on idle epoll iterations; glibc arena
  cap 2→1; item pool caps →128; per-conn fast-route key copy
  removed (exact pattern is the key); smaller initial
  poll/response buffers. Big bench median of 3 alternating,
  0 errors: dynamic 35.8k/34.0k rps c=1000/2000, echo 35.5k,
  p99 74.4/93.3/51.2ms, idle 3,000 served 0.12-0.15s, CPU
  5.28s, RSS 52.2MB; Bun.serve 37.8k/35.4k/36.0k, p99
  63.7/88.0/46.1ms, CPU 4.90s, RSS 41.9MB. Honest score:
  RSS gap narrowed ~11MB→~10MB, throughput ~0.95x, p99/CPU
  still lose. 1-2x in all is NOT claimed; loop continues.

- **Syscall-trim loop wave (2026-12-28).** Strace showed the
  dynamic lane already at 1 read + 1 send per request with
  epoll_wait batching ~220 events/call; remaining trims were
  per-connection: `accept4(SOCK_NONBLOCK|SOCK_CLOEXEC)` (no
  fcntl pair), TCP_QUICKACK dropped (NODELAY kept), epoll DEL
  skipped when close auto-removes (sole ref), read buffer
  grows once to full request size (1KB echo: 3 reads + 2
  allocs → 2 reads + 1 alloc, retained), JS
  last-content-type head shortcut. Big bench median of 3
  alternating, 0 errors: dynamic 34.8k/36.0k rps c=1000/2000,
  echo 34.2k, p99 69.4/86.7/51.3ms, idle 3,000 served 0.14s,
  CPU 5.17s, RSS 52.3MB; Bun.serve 38.9k/34.9k/35.1k, p99
  57.3/86.4/45.2ms, idle 0.11s, CPU 4.90s, RSS 42.1MB.
  Honest score ~0.89-1.03x throughput (VM-noisy), CPU/RSS/p99
  still lose. 1-2x in all is NOT claimed; loop continues.

- **Item-recycle + manual-parse loop wave (2026-12-28).**
  Loop-local item recycling (slot kept, generation bumped,
  cached for next acquire: no release-list append, pool mutex,
  slot free-list or pool pop per request), manual single-pass
  `parseHead` (split-iterator layers gone, same semantics),
  direct slot-cell clear on the done path, cached JS dispatch
  `Uint32Array` view. Swept and kept defaults: flush-every
  0/8/32/64, batch 32/64/256/512, GC cadence 0/1000, and
  handlerWorkers 2/3 (29.3k/28.4k c=1000, CPU 7.1/7.5s, RSS
  69.5/78.5MB — worse on this VM). Big bench median of 3
  alternating, 0 errors: dynamic 36.2k/35.2k rps c=1000/2000,
  echo 35.3k, p99 68.0/84.3/51.2ms, idle 3,000 served 0.13s,
  CPU 5.17s, RSS 51.3MB; Bun.serve 37.8k/35.6k/34.3k, p99
  65.6/82.6/47.4ms, idle 0.12s, CPU 4.99s, RSS 41.9MB.
  Honest score ~0.96-1.03x throughput, CPU/RSS/p99 still lose.
  1-2x in all is NOT claimed; loop continues.

- **Batch-accumulation + solo-lock loop wave (2026-12-28).**
  Profile first: flush/respond ~3.25s and poll ~2.5s of the
  suite, handler ~0.5s, finish ~0.49s; average dispatch batch
  was only ~13 requests, so poll/dispatch/flush cycles ran
  ~19k times per suite. Changes: real batch accumulation —
  after the first epoll wave, nonblocking/fast epoll passes
  with a microsecond `epoll_pwait2` deadline (default 200µs,
  `YATTA_NATIVE_BATCH_US`; gated on a >=4 first wave so
  low-load latency does not pay the window; batch grew to
  ~57 avg in profile), solo lock elision (single-thread loop
  with no workers yet skips pending/loop-queue spinlocks;
  locks resume before the first worker spawns), lock-free
  registry read, lazy io thread (pure loop-lane servers no
  longer spawn it), per-accept TCP_NODELAY setsockopt removed
  (inherited from the listen socket on Linux, verified) and
  fd->stream hashmap put skipped in single-thread mode
  (force-stop walks the loop conn list), respond skips
  loopProcess when nothing is pipelined, JS finish inlined
  for the common raw text/json shape, LightRequest field
  trim. Swept and kept defaults: accumulation 30/100/200µs
  (200 best median), flush-every 8/16/32 (16 kept). Big bench
  median of 6 alternating rounds, 0 errors (VM drifted
  slower mid-session; an earlier 3-round set same code minus
  accept trims measured parity 39.0k/34.8k/35.6k, CPU 4.89s):
  dynamic 34.1k/34.4k rps c=1000/2000, echo 32.5k, p50
  19.9/58.2/10.3ms, p99 76.0/91.1/54.2ms, idle 3,000 served
  0.16s, CPU 5.15s, RSS 50.2MB; Bun.serve 36.4k/36.2k/32.5k,
  p50 19.0/54.9/9.9ms, p99 62.7/81.8/51.8ms, idle 0.13s,
  CPU 5.06s, RSS 41.8MB. Honest score ~0.94-1.00x throughput,
  CPU gap narrowed, RSS gap ~10MB→~8.4MB, p50/p99/idle still
  lose. 1-2x in all is NOT claimed; loop continues. Next
  step: RSS (JSC arena/code-cache vs Bun native objects) and
  c=2000 queueing are the measured ceilings; handlerWorkers
  on a bigger host or moving handler execution into Zig
  (template/cache lanes, already winning) remain the paths
  past parity.

- **Mid-batch flush loop wave (2026-12-28).** Flush-every
  swept 8/16/24/32/64 alternating; default 16→32 (best
  c=1000/CPU balance, 64 hurt c=2000). Batch 128/512,
  window 50/400µs and a lower idle-GC threshold measured
  noise/no RSS gain, not kept. Big bench median of 3
  alternating, 0 errors: dynamic 37.4k/35.5k rps
  c=1000/2000, echo 32.3k, p99 65.3/87.1/54.4ms, idle
  3,000 served 0.12s, CPU 4.92s, RSS 50.1MB; Bun.serve
  37.1k/35.7k/36.8k, p99 61.3/87.7/47.2ms, idle 0.17s,
  CPU 5.02s, RSS 41.5MB. Native wins c=1000/CPU/idle,
  loses echo/RSS/p99. 1-2x in all is NOT claimed; loop
  continues.

- **Echo flush + RSS idle-GC wave (2026-12-28).** Async
  completions flush every 32 queued responses synchronously
  (was: whole microtask drain, response buffer ballooning to
  batch size), async finish shares the sync inline raw lane,
  raw prebuild places body at exact head offset (no memmove
  compaction; unicode digit-boundary shift only), identical-
  response cache slices only on repeat sighting, and one
  ungated full GC per idle period returns JSC arena anon
  pages (smaps ~10MB). Big bench 2 alternating rounds,
  0 errors: dynamic 33.5k/35.1k rps c=1000, 33.5k/33.5k
  c=2000, echo 33.7k/33.7k, CPU 5.20/5.08s, RSS
  49.4/48.4MB; Bun.serve 36.3k/36.2k, 31.9k/33.7k, echo
  32.4k/33.5k, CPU 5.44/5.25s, RSS 42.3/42.5MB. Native
  wins echo/c=2000/CPU, loses c=1000/echo p99/RSS.
  1-2x in all is NOT claimed; loop continues.

- **RSS trim wave (2026-12-28).** Idle GC now fires after
  120ms of quiet (was 1s; `YATTA_NATIVE_IDLE_GC_MS` overrides)
  and also calls new `yatta_server_trim`: item pool shrinks to
  a 32-item warm minimum and `malloc_trim` returns freed
  conn/item pages with the JS heap. Respond-harvest fusion
  (extra zero-timeout epoll pass inside respond) was tried in
  an isolated worktree and reverted — it lost both interleaved
  reps; strace shows syscalls already minimal (1 send + 1 read
  per request). Big bench 2 alternating rounds, 0 errors, VM
  noisy: dynamic 32.7k/34.0k rps c=1000, 29.7k/33.6k c=2000,
  echo 28.1k/29.0k, CPU 5.20/4.95s, RSS 49.1/48.9MB;
  Bun.serve 32.1k/31.2k, 25.1k/27.0k, echo 32.8k/27.6k, CPU
  5.35/5.54s, RSS 41.5/41.9MB. Native wins throughput/CPU
  this session, RSS gap ~7MB remains (JSC heap high-water +
  retained state, read before any idle period). 1-2x in all
  is NOT claimed; loop continues.

- **RSS idle-release + server-only FFI wave (2026-12-28).**
  Idle release frees burst-sized JS state before the idle GC
  (caches, last-seen copies, poll/response buffers shrink
  first), loop trim destroys cached items past 8 and frees
  burst-sized list capacities, held-connection buffers drop
  after 500ms idle, and the server dlopens only its 13 FFI
  symbols (full 46-symbol pack loads lazily on first non-server
  native API use). ReleaseSmall (text 1.20MB→0.65MB) and
  minor-GC cadence sweeps measured and rejected: RSS no gain,
  CPU worse/noise. Big bench alternating rounds, 0 errors:
  dynamic ~30.6k rps c=1000, 27.8-30.8k c=2000, echo
  27.6-29.5k, CPU 5.23/5.45s, RSS 48.4/48.9MB; Bun.serve
  31.1-31.8k, 30.3-30.7k, echo 28.1-29.1k, CPU 5.29/5.43s,
  RSS 41.8/41.9MB. Smaps: gap is anon +~6MB (JSC arena) and
  file +~3.5MB (native lib + FFI/JIT pages) after load; idle
  release returns anon, bench RSS reads after serve churn.
  1-2x in all is NOT claimed; loop continues.

- **Id-word dispatch wave (2026-12-28).** Request ids travel
  as the two u32 words Zig serializes, dispatch to response
  record — no per-request JS multiply to build a 64-bit id,
  no mod/divide pair splitting it back (BigInt only on
  upgrade/stream paths). Last-seen content-type shortcut
  carries its text/json classification (three string scans
  skipped per response). Profile: request-build ~124ms,
  finish ~333ms, handler ~1.04s per 250k-request suite;
  poll/flush syscall path dominates the rest. Big bench
  under shared VM load (render job + client sharing cores,
  absolutes a floor), 2 alternating rounds, 0 errors:
  dynamic 15.6k/13.8k rps c=1000, 14.9k/15.2k c=2000, echo
  13.2k/14.7k, CPU 5.45/5.41s, RSS 47.9/48.4MB; Bun.serve
  13.9k/14.6k, 15.4k/15.2k, echo 12.8k/10.6k, CPU
  5.80/5.96s, RSS 39.0/41.3MB. CPU wins both rounds,
  throughput mixed within load noise, RSS loses ~7MB.
  1-2x in all is NOT claimed; loop continues.

- **Bytes finish wave (2026-12-28).** Inline finish extracts
  the body with `res.bytes()` + `Bun.peek` instead of
  `res.text()` + peek + UTF-8 `encodeInto`: micro-measured
  ~1.2µs/req cheaper (502ms vs 661ms per 300k JSON responses,
  near Response.json-only cost) because string/JSON/binary
  bodies are already bytes inside Bun — the promise and the
  encode both vanish. The lane now also covers single-header
  binary bodies (was text/json only); SSE is still excluded
  before `bytes()` consumes the body, declared-length and
  stream-mark headers still fall through (header count 2+),
  and a streamed non-SSE body buffers whole exactly as the
  old text lane did. Repeated small bodies (<=256B) copy one
  cached raw response; larger bodies take two native copies
  (cached head + body). Swept and kept defaults this wave:
  batch 128/512, accumulation 50/400µs, flush-every 0/16/64,
  GC cadence 0/500 — all noise or worse under shared load;
  loop-thread lane (`YATTA_NATIVE_SINGLE=0`) overlapped
  throughput slightly up but CPU up too, default kept.
  Big bench under heavy shared VM load (absolutes ~11k rps
  are a floor, ratios are the signal), alternating A/B vs
  previous code, 0 errors: new dynamic 11.5k/11.5k rps
  c=1000, 10.4k/12.2k c=2000, echo 11.0k/10.2k, p99
  201/199, 473/306, 97/113ms, idle 3,000 served
  0.33/0.47s, CPU 5.91/5.56s, RSS 32.9/45.6MB (page-reclaim
  noisy this session); previous code 11.4k/11.1k,
  11.8k/11.9k, echo 10.8k/8.6k, CPU 5.67/5.96s; Bun.serve
  same session 11.9k c=1000, 12.2k c=2000, echo 10.9k, CPU
  6.05s, RSS 27.8MB, idle 0.53s. Honest score: echo and CPU
  at-or-ahead of Bun this session, GET throughput ~0.96x,
  RSS still loses. 1-2x in all is NOT claimed; loop
  continues. Next: RSS remainder and poll/flush syscall
  cost on the JS thread are the measured ceilings.

## Roadmap

Phase 1 native core pack (crypto/compression/JSON in core paths) →
Phase 2 native HTTP/WebSocket server (shipped, above) → Phase 3
vectors/uploads → Phase 4 Drak graphics pack → Phase 5 Drak
AI/world. Each phase ships alone, fallback always works, claims
only with measured numbers.

## Audit hardening (2026-12-29)

A pasted full-stack audit was verified claim-by-claim against the
code; the real bugs were fixed and the false ones rejected with
evidence (full list in [CHANGELOG.md](../CHANGELOG.md)). Headlines:
unread bodies snapshot before mid-batch flush (use-after-free),
worker pool no longer clamped to 8 (9th WebSocket deadlock),
rate-limit buckets evict (permanent 429 lockout), auto-promotion
reinstalls keep live caches, `public, max-age=0` is never cached,
smuggling guards (bare CR/LF, Transfer-Encoding, header `tchar`),
cache keys always include Host, TLS change-cipher-spec/KeyUpdate
hardening, and two fewer `epoll_ctl` syscalls per dynamic request.

Laptop check the same day (2 cores, separate load client, 100k
requests): Yatta Native 31,967 req/s, Raw Bun 29,741,
Elysia 29,631. Scheduler + graph overhead 0.0088 ms/op, 50k x 2KB JSON at 133,822 ops/s, peak RSS 74.7 MB.
Still not built, named honestly: io_uring loop (VM seccomp blocks
the probe), nonblocking WebSocket/TLS on the epoll loop, radix
trie routing, BEAT connection pooling, AVX2 vector dispatch.
