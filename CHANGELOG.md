# Changelog

All notable changes to Yatta JS are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0]

### Fixed — observability dashboard (2026-12-29)
- **Issues and Logs now populate for real handler failures.**
  `API.handle` converts a throw into a 500 response, so the observer
  only saw a finished Response and Issues stayed empty. The router
  now reports unrecognized failures to the observer sink
  (`src/types/error_reporter.ts`), with stack, route and trace id.
- **SSE stream no longer dies at ~10s on a standalone
  `observeDashboard` mount:** mounting starts the observer
  (idempotent) and the heartbeat is 5s, under Bun's default idle
  timeout. Hardware sampling also runs on standalone mounts.
- Dashboard health memory row judges RSS against system memory
  (Bun heap % flapped down/up); requests/min shows one decimal
  under 60/hour instead of `0/min`.
- **Dashboard reachable in production with `YATTA_OBSERVE_TOKEN`**
  (was 404 "Dashboard disabled" even with a valid token), and in
  `yatta dev`/playground without `NODE_ENV` set. Still fail-closed
  in production without a token.
- **DB instrumentation records on the original handle** — the
  table Proxy return was discarded by every caller, so no `db.*`
  spans/slow queries were recorded. Scaffold/playground servers
  set `idleTimeout: 255` and bypass instrumentation for `/_yatta/*`
  so dashboard polls don't pollute transactions.
- Runtime Control form no longer wiped by the 2s poll; issue
  Waterfall tab no longer hangs on "Loading waterfall…";
  Analysis/App Graph refresh while LIVE; pause stops all timers;
  health rows show real attached state (no fake green Database/
  Cache); sampled counts are labelled with the sample rate.

### Simplified — two lanes only (2026-12-29)
- **Removed the separate Yatta Native Fast and Yatta Native
  Auto lanes.** There are now two lanes: **Yatta** (app API)
  and **Yatta Native** (the merged best/fastest server:
  dynamic JS handlers, safe auto-promotion of
  declared-cacheable routes, and explicit zero-JS
  `fastRoutes` in one lane). Plain dynamic Native was the
  fastest configuration measured overall (CI 76,102 req/s vs
  Fast 54,489 / Auto 55,607; laptop 31,967 within spread of
  Fast 33,154 / Auto 32,647), so it is the benchmark entry —
  same workload as the other frameworks.
- **API:** `autoFastRoutes` (boolean | `"safe"` | options
  object, including the aggressive undeclared-response mode)
  is removed. Safe auto-promotion is built in;
  `autoPromote: false` disables it. Passing the old option
  throws a migration error instead of silently changing
  behavior. Undeclared responses never promote.

### Fixed — native audit wave (2026-12-29, pasted audit verified claim-by-claim)
- **Use-after-free:** unread request bodies are snapshotted before
  any mid-batch response flush can reuse the connection buffer;
  the response buffer now starts at 256 KiB, matching the poll
  batch.
- **WebSocket/chunked deadlock:** the worker pool is no longer
  clamped to 8 on the plain-HTTP lane (floor 32, cap 512, lazy
  spawn on demand) — the 9th concurrent WebSocket no longer
  waits forever. 12 WebSockets + 10 TLS connections proven at
  `workers: 2`.
- **Permanent 429 lockout:** rate-limit buckets evict when idle
  or refilled, in Zig and the JS twin (90k unique keys tested,
  fresh clients never denied); delimiter collisions in bucket
  keys are gone.
- **Auto-promotion cache:** reinstalling fast routes no longer
  leaks the old table or wipes live response caches/counters
  (shared refcounted cache adopted across reinstalls), and
  safe mode no longer caches `public, max-age=0` for 60s
  (token-parsed Cache-Control, `must-revalidate` respected).
- **Framing/smuggling:** non-ASCII response headers no longer
  truncate HTTP framing; bare CR/LF, unsupported or duplicated
  Transfer-Encoding, non-`tchar` header names and missing
  upgrade tokens are rejected; WebSocket `101` no longer carries
  a duplicate `connection: keep-alive`.
- **Cache poisoning:** cache keys always include the lowercased
  Host, and responses with uncovered `Vary:` or `max-age=0` /
  `s-maxage=0` are never stored, in both lanes.
- **TLS/WebSocket hardening:** plaintext change-cipher-spec is
  validated and count-capped, fragmented post-handshake
  KeyUpdate is reassembled and keys rotate, server control
  frames are capped at 125 bytes, `Expect: 100-continue` is
  answered only after the body-size check, and `httpsGet`
  rejects a `caPem` with no PEM header (it replaces system
  roots; it does not add to them).
- **Perf:** lazy EPOLLIN disarm removes two `epoll_ctl` syscalls
  per dynamic request, contiguous responses take plain `send()`
  instead of `sendmsg()`, auto-promotion no longer re-encodes
  every dynamic GET 200, publish encodes once per topic, and
  `malloc_trim` waits for 2s of quiet. The process-wide glibc
  arena cap is removed (musl builds link again).
- Verified: Zig harness 43/43 (ReleaseSafe + ReleaseFast),
  cross-builds for Windows/macOS/musl, native tests 64/64,
  full suite 2071 pass / 10 skip / 0 fail. Not built, named:
  io_uring loop, nonblocking WebSocket/TLS on the epoll loop,
  radix-trie routing, BEAT connection pooling.

### Fixed — native JS lane audit parity (2026-12-29)
- `observability.histogram` returned `null` for large-magnitude
  values (256-byte snapshot buffer vs Zig's 1600); `inc` no longer
  surfaces a failed counter create as the value `-2`, and
  `nativeCache.set`/`cacheSetMany` throw on full/OOM instead of
  silently dropping writes.
- JS twins now match Zig exactly: `reliability.backoffMs` includes
  the deterministic jitter, and `jsonCount` uses a token scanner
  (duplicate object keys, BOM, lone surrogates and invalid
  UTF-8 are rejected like the native scanner).
- Delimiter-framed batch/event APIs (`nativeEvents.emit`,
  `nativeBatch.jobPushMany`/`eventEmitMany`/`metricIncMany`) throw
  on inputs that would silently corrupt framing (newlines, empty
  job payloads, spaces/tabs in topics) in both lanes, until the
  wire format is length-prefixed on both sides. `poll` clamps
  negative/NaN cursors instead of wrapping to a huge u64.
- `beatPipeline` no longer replays commands over a second
  connection after a native io/overflow failure (non-idempotent
  commands could double-apply), and returns `[]` for no commands.
  `httpsGet` docs corrected: `caPem` replaces system roots in both
  lanes, it does not add to them.

### Fixed — observability dashboard live updates (2026-12-29)
- Dashboard boot no longer dies on an undefined `renderCockpit`
  listener before `connect()`/`fetchTelemetry()` run — the page
  rendered but stayed completely static.
- Live mode now polls telemetry every 2s alongside SSE events,
  so KPIs/hardware/uptime update even when the app is idle.
- A dashboard opened with `?token=` propagates that token to
  API calls (header) and the SSE stream (query), instead of
  loading HTML whose live requests all fail auth.
- Telemetry failures are shown in the dashboard footer instead
  of being swallowed silently.

### Changed — 1+2 low-core topology, native auto-observe cache, bench client isolation (2026-12-29)
- **Worker topology:** exactly-2-core default is now **1 CPU + 2 IO**
  (was 2+1). Run4 rotated sweep: 1+2 224,095 ops/s p50 22.97ms
  spread 14% vs 2+1 195,090 p50 29.51 spread 34%; earlier 2+1
  win was fixed-order/median-of-2 artifact on an IO-only sweep.
  CPU-heavy fleets pass `cpuWorkers: 2` explicitly.
- **Native:** safe-default auto-promotion observation is cached
  (per-target ctx + rejected-head negative cache), removing the
  ~3% per-request regex/lowercase cost on undeclared responses.
- **Bench:** comparison load client runs in its own process,
  ephemeral ports, stride-3 balanced rotation, 250ms settle,
  Native Auto lane included. Run4 Native/Fast -26%/-33% swing
  was in-process-client starvation on 2 cores, not a Fast
  regression (Fast lane unchanged; VM rotated head-to-head
  Fast 22,408 spread 3.4% > Yatta 20,743 / Raw 20,677).

### Changed — safe-default auto-promotion + bench methodology (2026-12-29)
- **Native Fast/Auto:** explicit `fastRoutes` unchanged.
  Auto-promotion is now on by default in safe mode only:
  responses declared cacheable (`Cache-Control: public`
  and/or positive `max-age`/`s-maxage`, no Vary/Set-Cookie/
  private/no-store) promote to Zig after 3 identical GET
  200s for at most min(max-age, 60s). Aggressive promotion
  of any identical public GET stays opt-in
  (`autoFastRoutes: true`/object); `false` disables.
  Identical-but-undeclared responses are not safe to promote
  silently (tenant/IP/custom-header dependence, logging).
- `tbenchmark`: 1 discarded warmup round + 3 rotated rounds,
  true median (median-of-2 picked the max; round 1 had up to
  3.6x cold-start bias on the laptop).
- `benchmark` layer decomposition interleaves raw IPC and
  end-to-end in AB/BA chunks (sequential measurement produced
  negative overhead from drift).
- `bench:workloads` big JSON tiers (25k/50k) run 3x, median
  reported — laptop 25k>50k dip did not reproduce in VM
  repeats (25k always ~half of 50k); one-off GC/thermal.

### Changed — worker runtime tuning from laptop benchmarks (2026-12-29)
- **Low-core default topology is now 2 CPU + 1 IO** on exactly
  2-core hosts (1+1 on 1 core). Two laptop sweeps bracketed it:
  before the scheduler fix 1+1 won (128,491 vs 111,465 ops/s for
  2+2); after it, 2+1 won (194,539 vs 146,163 for 1+1) — the
  runtime became worker-parallelism bound. `src/main.ts` no
  longer hardcodes 2+2. Explicit `cpuWorkers`/`ioWorkers`
  still override (IO-heavy fleets may prefer `ioWorkers: 2`).
- Deep-backlog dispatch batches grow to 128 tasks (was 64),
  cutting postMessage hops for burst JSON workloads.
- Native dynamic lane: minor-GC cadence default tightened
  (`YATTA_NATIVE_GC_BATCHES` 4000 -> 1000) to cut RSS held by
  dead JS objects; `bench:comparison` adds a labeled
  Yatta Native Auto (autoFastRoutes) entry, and
  `tbenchmark` rotates topology order over two rounds.
- **One shared deadline timer** replaces per-task `setTimeout`
  in the scheduler; sync subsystem handlers reply in the same
  worker turn with no promise hop. Burst dispatch measured
  ~20-44% faster at 50k concurrent tasks.
- **Opt-in backpressure:** `maxQueuedPerWorker` bounds queued
  tasks per worker; dispatch past the bound rejects with the
  exported `QueueFullError` instead of growing in-flight memory
  unboundedly. Unset keeps the previous unbounded behavior.
- Benchmark hygiene: warmup + GC between rungs, burst-to-
  completion latency (enqueue time included), default topology
  in `benchmark`/`bench:workloads`, and labeled Yatta Native /
  Yatta Native Fast entries in `bench:comparison`.

### Removed / breaking — protocol surface cut + safe defaults (2026-12-29)
- **BREAKING: MCP, WebDAV, gRPC-Web, DNS-over-HTTPS and WebFinger
  are removed.** The `/mcp`, `/dav`, `/grpc-web`, `/dns-query` and
  `/.well-known/webfinger` mounts are gone (those paths now fall
  through to your file routes), the `yatta.js/mcp`, `yatta.js/webdav`,
  `yatta.js/grpcweb`, `yatta.js/doh` and `yatta.js/webfinger`
  subpath exports are deleted, and `MCP_ENABLED`,
  `MCP_ALLOW_WRITE_FOR_ALL`, `MCP_REQUIRE_ADMIN`, `WEBDAV_ENABLED`,
  `WEBDAV_ALLOW_ANONYMOUS` and `WEBDAV_ALLOW_ANY_USER` no longer do
  anything. OAuth 2.0 + OIDC stay.
- **BREAKING: OAuth/OIDC mount only when configured.** `/oauth/*`
  and `/.well-known/openid-configuration` are served only when
  `OAUTH_CLIENTS` is a non-empty JSON list or `OAUTH_ENABLED=1`;
  otherwise they fall through to file routing (404 by default).
- **BREAKING: storage is private by default.** With no `authorize`
  callback, direct reads (`GET /storage/files/<key>`) now answer 403
  unless you explicitly acknowledge public reads with
  `publicReads: true`, and the storage explorer UI is never public —
  it requires an `authorize` callback. Signed URLs are unchanged:
  the signature is the credential, so signed delivery keeps working
  with no authorizer and no acknowledgement.
- The shipped `/realtime` endpoint now rate-limits inbound
  WebSocket messages by default: 100 messages per client per 10s
  window, then the socket is closed with code 1008. Build your own
  `createRealtime({ rateLimit: ... })` for a different budget.

### Added — zero-JS routes wave (2026-12-29)
- Fast routes: declarative `validate` (params/query/headers/body,
  400 in Zig), `jsonShape` typed JSON templates, `rateLimit`
  token bucket (429 in Zig), and opt-in `autoFastRoutes`
  promotion of repeated identical public GET responses to Zig
  with TTL expiry back to JS. Bun fallback mirrors all four.

### Fixed — native audit wave 4 (2026-12-29, Google AI Studio review)
- Graceful `stop(false)` in single-thread mode now tears down
  loop conns/epfd/wake_fd/item caches (was a permanent leak).
- WS close shutdown under the write lock (fd-reuse race);
  WS/TLS write mutexes are `std.Io.Mutex` (spin lock held across
  blocking send burned CPU); TLS WS frames coalesce into one
  record.
- cacheStore/fast-route builders propagate OOM (no truncated
  heads, no head-length underflow); strict chunk-size hex +
  trailer caps; mixed-newline http_parse; atomic registry gens.
- JS: dispatch finally (inDispatch/body copies), case-insensitive
  SSE/Set-Cookie checks, flush before GC/yield, readyTimer
  cleared on early stop, worker boot failure stops the server,
  bunFallback cache 16MiB byte budget + ttl guard, fast-route
  install errors surface, WS ping/pong/subscribe closed guards,
  cache/event buffer growth loops.
- Perf: worker-lane enqueue wakes the epoll loop (no 2ms stall),
  respond buckets by loop, accumulation passes skip retain/release,
  mallopt arenas 4 for TLS/loop-thread shapes.

### Fixed — native audit wave 3 (2026-12-29)
- Epoll: EPOLLIN disarms while a handler/stream owns the conn
  (pipelined bytes/HUP no longer spin the loop at 100% CPU).
- Response cache: vary matching is exact-token (`x-cookie` no
  longer bypasses the Cookie guard), credential flags scan every
  occurrence, cache keys include Host and all vary values.
- Fast routes: 1xx/204/304 drop body + content-length at install.
- JS lane: async non-Response answers 500 (was a hang), one bad
  batch item cannot poison siblings/flush state, stream pump
  stops on terminal chunk errors and splits >1MiB chunks,
  respBuf alignment, option range checks (port wrap), topic
  sets freed when empty, encode cache never retains
  values/payloads/heads.

### Improved — full-code speed/scale pass (2026-12-29)
- Zig engine: worker/TLS conns retain an 8KiB read buffer and
  large reads go direct into the destination (no 256-byte
  bites); chunked lines scan buffered bytes. Epoll MOD only on
  EPOLLOUT transitions, done-queue wakes only on 0→1 (no
  eventfd in single-thread), geometric buffer growth, tiered
  idle trim, cache vary/auth flags precomputed with a 16MiB
  per-route byte budget, retained item buffers shrink past
  64KiB. Bugs: idle clock updates per request/write, echo and
  cache routes send no body on HEAD, the 10000th request is
  served with `connection: close`, streaming never reads into
  the rbuf its item slices, invalid fast patterns skip to the
  JS handler instead of killing sibling routes.
- Framework: sync-propagating dispatch (sync handler+middleware
  completes inside dispatch, no promise layers; `API.handle`
  returns `Response | Promise<Response>` — `await` callers
  unaffected, direct `.then()` callers must await), observe
  sampling decided before Span/ALS with bounded issues/labels,
  auth session SQL hoisted + indexed expired cleanup, ORM
  include dedupe/chunked IN + insert/delete shape cache +
  single-statement writes skip explicit transactions, rate
  limiter sync fast path on the memory store, SSE shared
  heartbeat + byte cap + ring history, cache L1 `maxBytes`,
  jobs retention pruning, bounded job queue
  (`QueueFullError`).

### Fixed — native server JS-lane audit (2026-12-29)
- Request heads keep `content-length`, `connection` and
  `transfer-encoding` visible to handlers (Bun parity; the head
  cache keys on the raw head, so framing values cannot go stale).
  Invalid `Host` tokens (space/`@`/control/delimiters, bad port)
  fall back to the listen authority in `req.url`; `//...`
  targets stay paths and absolute-form userinfo is stripped to
  the Host authority.
- HEAD on streaming/SSE (and 204/304/1xx with a stream) cancels
  the body instead of pumping chunks the writer suppresses;
  HEAD keeps the declared `content-length` head.
- LightRequest `bodyUsed` follows Fetch semantics: `.body`
  access does not consume, body methods reject once used,
  `clone()` after a read throws, `json()` parse errors reject
  instead of throwing synchronously.
- `set-cookie` response heads are never retained in the JS
  head/raw-response caches. Target/peer decode caches populate
  only on second sighting; raw-repeat probing keeps its
  16-then-1/64 backoff and resets on a hit; raw head parts get a
  last-seen slot. Dead `peers` WeakMap / `respView` removed.
- Flush default is batch-end (`YATTA_NATIVE_FLUSH_EVERY=N`
  overrides; async completions still flush every 32). Zig
  workers auto-size to `clamp(availableParallelism, 2, 32)`
  when unset. Idle release splits: cheap cache/buffer drop at
  ~120ms quiet, full GC + native trim at >=2s quiet.
- Handler workers: stop during module import answers `stopped`;
  a live worker that dies respawns with capped exponential
  backoff (100ms→5s, 8 short-lived deaths per slot), while
  never-ready workers keep fail-fast startup semantics.

### Fixed — second native audit + handler-worker audit (2026-12-28)
- Framing: HEAD/204/304/1xx never leak a body on raw, classic,
  worker or handler-worker lanes (worker-lane raw responses were
  double-wrapped); async body rejection answers 500 instead of
  hanging; `__proto__`/`constructor` request headers survive.
- Handler workers: drop-in worker with ready/error/stop/dead
  handshake, `server.ready` promise, validation and module-path
  checks before binding, TLS/cache raw-lane facts forwarded,
  `upgrade()`/`publish()` honestly unsupported, worker
  `server.stop()` cannot kill siblings, dead-worker accounting
  is once-per-worker, generation-tagged Zig handles stop stale
  workers answering a reused slot, macrotask yield under load.
- Zig: atomic `conn.loop`, locked pending reads, registry slot
  reserved before bind (no leaked listener on registry-full),
  fast-route install validates whole buffer and keeps old table
  on failure, strict httpParse (extra token, chunked+CL, CL 0
  vs 5, long paths), length-prefixed cache batch wire (empty /
  newline values survive), 16-shard cache/buckets/breakers,
  8-slot TLS metric caches, TLS keypair precomputed, session-id
  and signature-algorithms bounds, AEAD record limit, saturating
  counters, persistent vector pool + 4 accumulators, respond
  wake bitmask, lazy io thread with failure retry, fd cleanup.
- Rejected with evidence: solo retain/release skip (handoff can
  spawn a worker mid-batch; retain is the protection), poll
  coarse-clock skip (worker/TLS cache would serve expired
  entries after idle).
- Big bench only (100k c=1000, 100k c=2000, echo 1KB 50k
  c=500, 3,000 idle; 2 alternating rounds, 0 errors): native
  34.6k/39.6k rps c=1000, 33.5k/36.5k c=2000, echo
  27.7k/33.1k, CPU 5.01/4.63s, RSS 49.1/50.2MB, idle served
  0.17/0.09s; Bun.serve 36.3k/35.2k, 32.2k/31.4k, echo
  26.7k/27.2k, CPU 5.85/5.97s, RSS 42.4/42.2MB, idle
  0.09/0.10s. Native wins throughput/CPU, loses RSS ~7MB.

### Fixed — native audit hardening (2026-12-28)
- Second verifier pass: response cache never serves/stores
  personalized responses (Authorization/Cookie bypass unless
  varied on; `Cache-Control: private/no-store/no-cache` and
  Set-Cookie never stored), TLS handshake flights over 16KiB
  split into legal records, queued loop output capped at
  4MiB per connection, 64KiB head cap enforced even when the
  terminator is present, WebSocket client frames must be
  masked with RSV=0, control-frame and fragmentation rules
  enforced, Transfer-Encoding exact-token only, colon-less /
  space-before-colon headers and extra request-line tokens
  rejected, cache-stats sweep caps scanned entries, template
  render caps before append, histogram rejects non-finite.
- Full audit of `native/zig/yatta_native.zig` verified claim by
  claim; real bugs fixed, wrong claims rejected with evidence.
  Concurrency/lifetime: request items and WebSocket conns are
  now refcounted (retained inflight lookup, claim state on
  respond, per-slot generations, item structs never destroyed
  under a stale pointer), done-batch staging can no longer
  overflow its stack buffer, TLS KeyUpdate rotates write keys
  under the write mutex, stop is idempotent and force-stop
  aborts pending/streaming work and wakes chunk pumps, and
  stale epoll connection pointers are retained across the batch.
- Correctness/security: strict HTTP version and digits-only
  agreeing Content-Length (chunked + Content-Length rejected),
  chunked-size overflow rejected, wildcard capture bound fixed,
  fast-route echo/template heads no longer silently empty past
  ~950B of custom headers, mid-path wildcards no longer swallow
  the rest of the pattern, event poll returns large payloads
  instead of dropping them, cache stats sweep on the caller's
  clock, httpsGet is bounded by the caller buffer, ALPN is
  parsed per RFC 7301, body preallocation is capped so a small
  header cannot force a huge alloc, and SO_REUSEADDR /
  SO_REUSEPORT are set separately (REUSEPORT only when asked).
  `YATTA_NATIVE_MALLOPT=0` opts out of the malloc trim tuning.
- Optimizations: TTAS spin mutex, incremental head scan,
  coarse clock on accept, real batch-wait deadline, fast-route
  install branches before building unused static responses.
  Rejected: growing the per-connection read buffer 256B ->
  1024B (idle RSS matters more; the heap buffer is retained
  after the first request anyway).
- Big bench only (100k c=1000, 100k c=2000, echo 1KB 50k
  c=500, 3,000 idle; 2 alternating rounds, 0 errors): native
  13.3k/14.9k rps c=1000, 13.5k/15.2k c=2000, echo
  12.1k/12.5k, CPU 5.54/5.33s, RSS 47.0/45.9MB, idle served
  0.41/0.53s; Bun.serve 15.4k/13.9k, 13.6k/13.4k, echo
  10.9k/11.4k, CPU 5.75/6.00s, RSS 41.7/41.1MB, idle
  0.33/0.44s. No audit-fix regression; RSS still loses ~5MB.

### Improved — native dynamic lane: bytes finish
- Inline finish extracts response bodies with `res.bytes()` +
  `Bun.peek` instead of `res.text()` + peek + UTF-8 encode
  (micro: 502ms vs 661ms per 300k JSON responses), and now
  covers single-header binary bodies too; SSE still excluded
  before the body is consumed, declared-length/stream-mark
  shapes still fall through. Repeated small bodies copy one
  cached raw response, larger bodies two native copies.
  Big bench under heavy shared VM load (absolutes a floor),
  alternating A/B, 0 errors: dynamic 11.5k/11.5k rps c=1000,
  10.4k/12.2k c=2000, echo 11.0k/10.2k, CPU 5.91/5.56s,
  idle 3,000 served 0.33/0.47s; previous code 11.4k/11.1k,
  11.8k/11.9k, echo 10.8k/8.6k, CPU 5.67/5.96s; Bun.serve
  11.9k/12.2k, echo 10.9k, CPU 6.05s, RSS 27.8MB vs native
  32.9/45.6MB (reclaim-noisy). Echo/CPU at-or-ahead, GET
  ~0.96x, RSS still loses. 1-2x in all NOT reached; loop
  continues.

### Improved — native dynamic lane: body decode + headers getter
- LightRequest `text()`/`json()` decode via the shared
  TextDecoder instead of a Buffer view + toString (measured
  faster on 1KB bodies), and inline finish reads `res.headers`
  once for count + content-type. Big bench under heavy shared
  VM load (absolutes are a floor, ratios are the signal),
  alternating rounds, 0 errors: dynamic 13.3k/12.7k rps
  c=1000, 12.5k/13.5k c=2000, echo 12.2k/12.2k, CPU
  5.59/5.66s, RSS 47.6/48.0MB, idle 3,000 served 0.30/0.42s;
  Bun.serve 13.9k/13.2k, 13.2k/11.9k, echo 12.0k/10.7k, CPU
  5.88/5.83s, RSS 41.4/40.5MB, idle 0.42/0.48s. Native wins
  echo/CPU/idle, c=1000 slightly behind, RSS still loses
  ~6-7MB. 1-2x in all NOT reached; loop continues.

### Improved — native dynamic lane: id-word dispatch + content-type shortcut
- Request ids now travel as the two u32 words Zig already
  serializes, end to end (dispatch -> handler -> response
  record): the per-request JS multiply to build a 64-bit id
  and the mod/divide pair to split it back for the response
  record are gone (BigInt only on upgrade/stream paths).
  The last-seen content-type shortcut now carries its
  text/json classification, skipping three string scans per
  response. Profile after: request-build ~124ms + finish
  ~333ms per 250k-request suite; handler ~1.04s, the rest
  poll/flush syscall path. Big bench under shared VM load
  (Isaiah render + client on the same cores; absolutes are a
  floor, ratios are the signal), 2 alternating rounds,
  0 errors: dynamic 15.6k/13.8k rps c=1000, 14.9k/15.2k
  c=2000, echo 13.2k/14.7k, CPU 5.45/5.41s, RSS
  47.9/48.4MB; Bun.serve 13.9k/14.6k, 15.4k/15.2k, echo
  12.8k/10.6k, CPU 5.80/5.96s, RSS 39.0/41.3MB. Native wins
  CPU both rounds, throughput mixed within load noise, RSS
  still loses ~7MB. 1-2x in all NOT reached; loop continues.

### Improved — native dynamic lane: RSS idle release + server-only FFI
- Idle release now frees burst-sized JS state before the idle
  GC (parse/head/response caches, last-seen copies, 256KiB poll
  and grown response buffers shrink first), Zig loop trim
  destroys cached items past 8 and frees burst-sized list
  capacities, held-connection buffers drop after 500ms idle
  (was 2s), and the server dlopens only its 13 FFI symbols
  instead of the full 46-symbol native pack (full pack loads
  lazily if another native API is used). ReleaseSmall and
  minor-GC cadence sweeps were measured and rejected (RSS no
  gain, CPU worse / noise). Big bench, alternating rounds,
  0 errors, VM noisy: dynamic ~30.6k rps c=1000, 27.8-30.8k
  c=2000, echo 27.6-29.5k, CPU 5.23/5.45s, RSS 48.4/48.9MB;
  Bun.serve 31.1-31.8k, 30.3-30.7k, echo 28.1-29.1k, CPU
  5.29/5.43s, RSS 41.8/41.9MB. RSS gap ~7MB remains (JSC
  arena/code-cache + native lib pages vs Bun native objects,
  read after serve churn, before idle release). 1-2x in all
  NOT reached; loop continues.

### Improved — native dynamic lane: RSS trim
- Idle GC fires after 120ms of quiet (was 1s,
  `YATTA_NATIVE_IDLE_GC_MS` overrides) and calls new
  `yatta_server_trim`: item pool shrinks to 32 warm items,
  `malloc_trim` returns freed pages with the JS heap. Big
  bench 2 alternating rounds, 0 errors: dynamic
  32.7k/34.0k rps c=1000, 29.7k/33.6k c=2000, echo
  28.1k/29.0k, CPU 5.20/4.95s, RSS 49.1/48.9MB; Bun.serve
  32.1k/31.2k, 25.1k/27.0k, echo 32.8k/27.6k, CPU
  5.35/5.54s, RSS 41.5/41.9MB. Throughput/CPU win this
  session, RSS still loses ~7MB. 1-2x in all NOT reached.

### Improved — native dynamic lane: echo flush + RSS idle GC
- Async handler completions (echo shape) now flush every
  `YATTA_NATIVE_FLUSH_EVERY` (32) queued responses synchronously
  instead of waiting for the whole microtask drain — bounds
  response-buffer growth and tail latency, connections recycle
  sooner. Async finish uses the same inline raw lane as sync
  handlers. Raw response prebuild places the body at the exact
  head offset (ASCII digit-count guess; non-ASCII digit-boundary
  crossing shifts by the digit difference) — the 1KB memmove
  compaction is gone. The identical-response cache only slices
  after a repeat sighting, so varied bodies never pay the copy.
  Idle GC: one ungated full GC per idle period (the old heap
  thresholds never fired while JSC arena/code-cache anon pages
  held RSS; smaps showed ~10MB returned on idle).
  Big bench, 2 alternating rounds, 0 errors, VM noisy:
  dynamic 33.5k/35.1k rps c=1000, 33.5k/33.5k c=2000, echo
  33.7k/33.7k, p99 echo 57.2/52.5ms, idle 3,000 served
  0.16/0.13s, CPU 5.20/5.08s, RSS 49.4/48.4MB; Bun.serve
  36.3k/36.2k, 31.9k/33.7k, echo 32.4k/33.5k, p99 echo
  44.7/47.0ms, idle 0.14/0.11s, CPU 5.44/5.25s, RSS
  42.3/42.5MB. Honest score: native wins echo throughput,
  c=2000 and CPU; loses c=1000, echo p99 and RSS (gap
  ~8.6MB -> ~6-7MB). 1-2x in all NOT reached, loop continues.

### Improved — native dynamic lane: mid-batch flush 32
- Mid-batch response flush default 16→32 sync responses
  (`YATTA_NATIVE_FLUSH_EVERY` still overrides; swept
  8/16/24/32/64 alternating on the big bench — 32 best
  c=1000/CPU balance, 64 hurt c=2000). Batch-size/window
  sweeps (128/512, 50/400µs) and a lower idle-GC threshold
  measured noise/no RSS gain and were not kept. Big bench
  median of 3 alternating rounds, 0 errors, VM noisy:
  dynamic 37.4k/35.5k rps c=1000/2000, echo 32.3k, p50
  18.3/57.3/9.8ms, p99 65.3/87.1/54.4ms, idle 3,000
  served 0.12s, CPU 4.92s, RSS 50.1MB; Bun.serve
  37.1k/35.7k/36.8k, p50 19.5/57.0/8.9ms, p99
  61.3/87.7/47.2ms, idle 0.17s, CPU 5.02s, RSS 41.5MB.
  Honest score: native wins c=1000 throughput, CPU and
  idle-serve; loses echo throughput, RSS and p99.
  1-2x in all NOT reached, loop continues.

### Improved — native dynamic lane: head-parse cache + poll buffer
- Per-connection head-parse cache: identical keep-alive head
  bytes reuse parsed method/target offsets and flags (memcmp
  replaces the header scan; changed heads re-parse, regression
  tested on one raw connection), poll buffer 64KiB→256KiB so
  1KB-echo dispatch batches reach the 256 target instead of
  capping at ~62 items (idle shrink to 32KiB unchanged),
  respond chunk 128→256 entries. Big bench, 2 paired
  alternating rounds, 0 errors, VM noisy: dynamic
  36.1k/37.2k rps c=1000/2000, echo 35.9k, p99
  71/94/46ms, idle 3,000 served 0.17s, CPU 4.97s, RSS
  49.7MB; Bun.serve 37.1k/34.2k/35.7k, p99 66/86/49ms,
  idle 0.16s, CPU 4.98s, RSS 41.8MB. Honest score
  ~0.97-1.09x throughput, CPU parity, RSS/p99 still lose.
  1-2x in all NOT reached, loop continues.

### Improved — native dynamic lane: batch 256 + conn shrink
- Dispatch batch target 128→256 (swept 64/128/256/512
  alternating on the big bench; 256 best c=1000/echo/CPU,
  512 hurt echo p50), Conn inline read buffer 512→256B,
  peer_len/idle/loop indices narrowed, idle (>2s) loop
  connections drop retained out/head/render/key buffers and
  grown read buffers (1s scan cadence) so held sockets track
  live state. Flush/GC/batch-window knob sweeps measured
  noise; defaults kept. Big bench median of 3 alternating,
  0 errors, VM shared/noisy: dynamic 36.3k/34.7k rps
  c=1000/2000, echo 33.1k, p99 69.3/88.9/53.1ms, idle
  3,000 served 0.15s, CPU 5.02s, RSS 49.3MB; Bun.serve
  36.8k/36.1k/36.0k, p99 67.6/79.2/45.7ms, idle 0.15s,
  CPU 5.00s, RSS 41.6MB. Honest score ~0.92-0.99x
  throughput, CPU/idle parity, RSS/p99 still lose.
  1-2x in all NOT reached, loop continues.

### Improved — native dynamic lane: batch accumulation + solo locks
- Real batch accumulation after the first epoll wave
  (microsecond `epoll_pwait2` deadline, default 200µs via
  `YATTA_NATIVE_BATCH_US`, gated on load so low-load latency
  is unchanged; average dispatch batch ~13→~57), solo lock
  elision in single-thread mode, lock-free registry read,
  lazy io thread, inherited TCP_NODELAY (per-accept
  setsockopt removed), single-thread accept hashmap skip,
  respond pipelined-check skip, inlined JS finish for the
  common raw text/json shape, LightRequest field trim.
  Big bench median of 6 alternating rounds, 0 errors:
  dynamic 34.1k/34.4k rps c=1000/2000, echo 32.5k, p99
  76.0/91.1/54.2ms, idle 3,000 served 0.16s, CPU 5.15s,
  RSS 50.2MB; Bun.serve 36.4k/36.2k/32.5k, p99
  62.7/81.8/51.8ms, idle 0.13s, CPU 5.06s, RSS 41.8MB
  (VM noisy; an earlier same-session set measured parity).
  Honest score ~0.94-1.00x throughput, CPU/RSS gaps
  narrowed, p99/RSS still lose. 1-2x in all NOT reached,
  loop continues.

### Improved — native dynamic lane: item-recycle + manual parse
- Loop-local item recycling (slot kept, generation bumped,
  cached for next acquire — no release-list append, pool
  mutex, slot free-list or pool pop per request), manual
  single-pass head parse (same semantics, split-iterator
  layers gone), direct slot-cell clear on the done path,
  cached JS dispatch `Uint32Array` view. Flush/batch/GC
  sweeps and handlerWorkers 2/3 measured worse or noise;
  defaults kept. Big bench median of 3 alternating, 0
  errors: dynamic 36.2k/35.2k rps c=1000/2000, echo 35.3k,
  p99 68.0/84.3/51.2ms, idle 3,000 served 0.13s, CPU
  5.17s, RSS 51.3MB; Bun.serve 37.8k/35.6k/34.3k, p99
  65.6/82.6/47.4ms, idle 0.12s, CPU 4.99s, RSS 41.9MB.
  Honest score ~0.96-1.03x throughput, CPU/RSS/p99 still
  lose. 1-2x in all NOT reached, loop continues.

### Improved — native dynamic lane: syscall-trim loop
- `accept4(SOCK_NONBLOCK|SOCK_CLOEXEC)` on Linux (accepted
  sockets born nonblocking; fcntl GETFL+SETFL pair per
  connection gone), TCP_QUICKACK setsockopt dropped (the
  response packet ACKs request data; TCP_NODELAY kept),
  epoll DEL skipped when the closing fd auto-removes itself
  (sole-ref destroy), read buffer grows once to the full
  request size instead of doubling from 512B (1KB echo body
  was 3 reads + 2 allocs, now 2 reads + 1 alloc, retained),
  JS last-content-type head shortcut skips the Map hash.
  Strace before: already 1 read + 1 send per request,
  epoll_wait batched ~220 events/call. Big bench median of
  3 alternating, 0 errors: dynamic 34.8k/36.0k rps
  c=1000/2000, echo 34.2k, p99 69.4/86.7/51.3ms, idle 3,000
  served 0.14s, CPU 5.17s, RSS 52.3MB; Bun.serve
  38.9k/34.9k/35.1k, p99 57.3/86.4/45.2ms, idle 0.11s,
  CPU 4.90s, RSS 42.1MB. Honest score ~0.89-1.03x
  throughput (VM-noisy), CPU/RSS/p99 still lose.
  1-2x in all NOT reached, loop continues.

### Improved — native dynamic lane: RSS/p99 loop
- FIFO pending order (newest-first reorder removed: with a
  bounded poll it starved old items into p99), poll batch cap
  = accumulation target (default 256→128), mid-batch response
  flush every 16 sync responses on the serialized lane
  (`YATTA_NATIVE_FLUSH_EVERY`), minor-GC cadence tunable
  (`YATTA_NATIVE_GC_BATCHES`, default unchanged), idle GC gate
  2s→1s, `malloc_trim` only on idle epoll iterations (mid-load
  trim re-faults pages into p99), glibc arena cap 2→1, item
  pool caps →128, per-conn fast-route key copy removed (exact
  pattern is the key), smaller initial poll/response buffers.
  Big bench median of 3 alternating, 0 errors: dynamic
  35.8k/34.0k rps c=1000/2000, echo 35.5k, p99
  74.4/93.3/51.2ms, CPU 5.28s, RSS 52.2MB; Bun.serve
  37.8k/35.4k/36.0k, p99 63.7/88.0/46.1ms, CPU 4.90s,
  RSS 41.9MB. RSS gap ~11MB→~10MB, p99 still loses.
  1-2x in all NOT reached, loop continues.

### Improved — native dynamic lane: finish/flush/RSS
- `mallopt` arena/trim tuning, unconditional periodic
  `malloc_trim`, smaller retained item pools and per-connection
  buffer, `send(MSG_NOSIGNAL|MSG_DONTWAIT)` raw flush, lazy
  pointer-dispatch buffer, tighter idle GC/buffer shrink.
  Big bench two alternating runs: dynamic ~35.5-36.2k rps
  c=1000, 33.2-36.4k c=2000, echo ~33.3-33.8k, CPU
  5.11-5.25s, RSS 52.5-54.1MB vs Bun.serve ~35.7-36.6k /
  30.4-34.7k / 33.0-35.5k, CPU 5.10-5.29s, RSS ~42MB —
  throughput/CPU roughly parity, p99 and RSS still lose.
  1-2x in all NOT reached, loop continues.

### Improved — native dynamic lane: aligned batch records
- Poll/respond batch records are now 4-byte aligned (32-byte
  poll header, padded response records) so JS reads/writes them
  through `Uint32Array` instead of per-field `DataView` calls;
  poll buffer halved to 128KiB, FFI length cached, sync
  non-upgrade responses skip one dispatch layer. Big bench
  (100k c=1000, 100k c=2000, echo 50k c=500, 3,000 idle;
  VM heavily loaded, medians of 3): dynamic 24.3k/21.7k/20.6k
  rps vs Bun.serve 24.0k/23.3k/21.8k (~0.93-1.01x), CPU
  5.64s vs 5.22s, RSS ~55MB vs ~42MB — 1-2x in all NOT
  reached, loop continues; template/cache/fast Zig lanes
  remain the lanes that beat Bun.

### Added — native pointer-dispatch prototype (opt-in)
- `pointerDispatch: true` / `YATTA_NATIVE_POINTER_DISPATCH=1`:
  Zig writes 96-byte descriptors pointing at request slices
  instead of copying payloads into the serialized poll buffer;
  JS views slices in place. Big bench median of 5: parity on
  GET, echo/CPU/RSS/p99 lose vs serialized — stays opt-in,
  serialized remains default. Ignored with `handlerWorkers`.

### Improved — native dynamic lane: micro-hop removal
- Sync dispatch batches no longer pay two microtask hops or a
  redundant flush microtask (async-pending tracking); duplicate
  TCP_NODELAY setsockopt on accept removed. Big bench median
  of 3: dynamic ~0.92-0.96x Bun throughput, still losing
  CPU/RSS/p99 — named, not claimed as a win.

### Improved — native dynamic lane: single-thread loop, light Request, raw responses
- Single-thread mode (default on Linux plain HTTP,
  `singleThread: false` / `YATTA_NATIVE_SINGLE=0` restores loop
  threads; forced off with `handlerWorkers`): the JS thread
  drives the Zig epoll loop itself, Bun-style — no loop thread,
  eventfd or futex hops; responses write inline from the JS
  response buffer with no copy.
- Light Request: prototype-chained twin (`instanceof Request`
  holds) with plain url/method fields, private Headers copy
  materialized only on first access, body reads from buffered
  bytes (copy deferred until batch end if still unread);
  `clone()` returns a real Request for forwarding (`fetch(req)`
  needs internal slots — documented in code).
- Raw prebuilt responses: JS builds head+body contiguous
  (single-entry cache for repeated identical responses), Zig
  does one `write()`; TLS and cache-route lanes keep the
  classic split head/body path. `Bun.peek` synchronous body
  extraction, numeric HTTP ids (no BigInt on the hot path),
  adaptive batch accumulation, TCP_NODELAY per accepted
  socket, kernel socket-buffer autotuning restored.
- Big bench (100k c=1000, 100k c=2000, echo 50k c=500, 3,000
  idle; median of 3 alternating, 0 errors, noisy VM): dynamic
  36.5k/32.3k/32.4k rps vs Bun.serve 35.7k/33.1k/34.9k
  (~0.93-1.02x, up from ~0.84-0.91x), CPU 5.41s vs 5.21s,
  RSS ~55MB vs ~42MB, p99 and idle-serve still lose. Dynamic
  lane improved, 1-2x in all is NOT reached and not claimed;
  iteration continues.

### Added — native template + response-cache routes (handler execution in Zig, opt-in)
- `fastRoutes` keys may be patterns (`GET /users/:id`,
  `GET /files/*`). `template:` renders in Zig per hit
  (`{{params.id}} {{query.q}} {{headers.x}} {{body}}`,
  `{{json:...}}` escaping) — zero JS. `cache: { ttlMs,
  varyHeaders }` runs the JS handler on first hit, stores the
  200 response in Zig (bounded 4096 keys/route, Set-Cookie and
  streaming never cached), serves hits from Zig until TTL;
  `stats()` gains `cache_hits=`/`cache_misses=`. Bun.serve
  fallback renders/caches in JS with the same semantics.
- Big bench (100k c=1000, 100k c=2000, echo 50k c=500, 3,000
  idle; median of 3 alternating, 0 errors): template
  51.6k/41.6k/45.7k rps vs Bun.serve 44.6k/37.6k/36.1k
  (~1.11-1.27x), cache 43.5k/39.5k/44.0k (~0.98-1.22x),
  suite CPU ~3.85s vs Bun 4.44s, RSS ~39-41MB both, idle
  served ~0.1-0.15s both. Arbitrary-JS dynamic lane unchanged
  (~0.84-0.91x of Bun) — template/cache is the opt-in path
  past it, not a claim that all handlers moved.

### Improved — native dynamic-lane iteration (slot inflight, dedupe, zero-copy)
- Slot-array inflight (lock-free get), poll-batch head/target/peer
  dedupe, zero-copy head/body, loop-local pending batch, batched
  done/acquire/release, no loop-lane futex wake, 100µs batch
  window, JS cached Headers/URL/head + single-header fast path.
- Big bench median-of-3 alternating: dynamic 30.1k/29.3k rps
  c=1000/2000, echo 27.8k, CPU 6.72s vs Bun.serve
  35.9k/32.3k/32.8k, CPU 5.23s — dynamic lane still loses to
  Bun (~0.84-0.91x); fast lane 37.5k/33.2k/34.5k, CPU 4.80s,
  beats Bun. Direct-write from JS thread measured worse, reverted.

### Improved — native epoll event-loop server (Linux plain HTTP)
- Plain HTTP moved from worker-per-connection to epoll loops:
  accept/read/parse/fast-route write inline, dynamic requests
  batch to JS with 300µs/64-item accumulation, one eventfd wake
  per response batch, streaming pumped from the loop,
  WS-upgrade/chunked/TLS hand off to lazily-spawned workers.
- Retained item copy buffers (zero steady-state malloc), libc
  allocator + malloc_trim, idle JS GC, TCP_QUICKACK/BUSY_POLL,
  contiguous fast-route responses, JS dispatch without
  async-function layers, text-body encodeInto fast path.
- `handlerWorkers`/`handlerModule`: parallel JS handler threads
  sharing the Zig queue (no WebSocket handlers in that mode).
- App `/healthz` is now a Zig fast route.
- Fast routes gained `echo: true` (reflect request body in Zig).
- Big bench median-of-3: fast lane 40.4k/36.3k rps c=1000/2000
  vs Bun.serve 37.1k/35.7k, echo 38.3k vs 38.4k, CPU 4.43s vs
  4.81s, RSS 37.9MB vs 39.3MB, idle 3,000 served 0.15s vs
  0.11s; dynamic JS lane 32.6k/31.7k, echo 29.2k, CPU 6.59s,
  RSS 57.8MB — Bun still wins the dynamic lane and idle serve.

### Improved — native AI-Studio checklist wave (locks, sharing, churn, queues)
- Lock contention: fast routes are RCU (atomic table pointer, no
  lock per hit); inflight map sharded 16 ways; ws/streams locks
  split from inflight; metric counters are atomic cells with a
  thread-local name cache (no lock after first sight), histograms
  lock per-histogram only.
- False sharing: spin mutexes and hot atomics (next_id, served,
  epochs, conn_waiting) padded to their own 64B cache lines;
  served counter batched per worker (flush every 64).
- Heap churn: bounded Item pool, pending/idle list capacity
  retained across polls, zero-copy buffered request body (echo
  no longer alloc+memcpy), inline conn read buffer + peer string
  (one alloc per connection), TLS records stack-buffered with
  in-place decrypt (was 2 heap allocs per record each way).
- Bounded queues + backpressure everywhere: pending 8192, conn
  ring 65536, idle 65536, WS pre-ready 1024 frames/8MiB, stream
  chunks 256/16MiB (chunk FFI returns -4, JS pauses and retries),
  cache/jobs 1M, named buckets/breakers/counters/histograms
  65536. Overflow counted in stats as `rejected=` (+ `idle=`).
- Syscall/copy: chunked + WS frames + simple errors one writev;
  TCP_NODELAY/socket-buffer clamp set once on the listen socket
  and inherited (3 setsockopt saved per accept); idle-ready
  batching (one lock + one futex wake per epoll batch).
- O(N) scans removed: conn ring queue (was O(n) compaction under
  lock), O(1) idle removal via stored index, idle-expiry gated
  on earliest deadline, chunk pop via head index, event poll
  jumps by sequence, bounded cache-stats sweep, poll leftover
  merged outside the lock.
- Logging/metrics: JS error logging rate-limited (1/s + suppressed
  count); head/response caches evict oldest instead of clear-all.
- Big bench (100k c=1000/2000, echo 50k c=500, 3,000 idle, 0
  errors, two runs): fast 31.5-32.1k rps c=1000 (baseline 29.4k),
  30.4-30.6k c=2000 (27.9k), CPU 7.4-7.7s (8.1s); native JS lane
  22.6-23.9k c=1000 (23.3k), CPU ~10.8s (11.2s); echo mixed
  20.1-23.1k. RSS measured higher this wave (~80-90MB vs
  69-80MB baseline, pool/spare retention + VM noise). Bun.serve
  still wins many-connection throughput/CPU/RSS/p99 — full
  numbers in docs/native.md.

### Improved — native fairness + zero-copy wave (big tests only)
- Worker fairness: bounded 4-response quantum per pick, then the
  connection yields to the back of the accept queue (pipelined
  data served first; data-less picks park on epoll). Fixes the
  c=1000 p99 disaster where 32 workers hogged 32 sockets while
  ~968 connections sat unread.
- Zero-copy request-head parse in the connection read buffer
  (head duped only when a body read would overwrite it), split
  pending/inflight locks, wake-on-empty enqueue, nonblocking
  accept drain on Linux, 128-answer poll passes, reusable JS
  response buffer (no per-response allocation/copy), single-pass
  response-header scan.
- Big bench (`benchmarks/native-big.ts`, 100k req c=1000/2000,
  echo 50k c=500, 3,000 idle, 0 errors): fast route 30.6k→~27-33k
  rps with p99 860→~108-168ms, echo 16.5k→~21-24k; native JS lane
  22.1k→~23-24k rps, p99 1058→~185ms, CPU 11.4→~10.5s, RSS
  87→~77MB. Bun.serve still wins throughput/CPU/RSS/p99 —
  full honest numbers in docs/native.md.

### Improved — $12-challenge top-5 + top-Zig study applied to native
- Studied FicshScript/Rust/F#/Mojo/HolyPHP leaders and Zig #14
  (280k users); re-implemented the transferable ideas, no code
  copied: batched accept drain, TCP_DEFER_ACCEPT/NODELAY, 16 KiB
  socket-buffer clamp, backlog 65535, bounded 64-answer passes
  (newest-first under deep backlog, 8s aging), SQLite 64 MiB
  page cache + temp_store=MEMORY + background PASSIVE WAL
  checkpoint (autocheckpoint off the write path), io_uring
  runtime probe in server stats (this VM: EPERM, `io_uring=0`).
- Big bench `benchmarks/native-big.ts`: 100k req c=1000/2000,
  echo 50k c=500, 3,000 idle held+served, 0 errors; Bun still
  wins many-connection throughput/CPU/RSS, native wins p50 —
  full honest numbers in docs/native.md.

### Added — native fast routes (hot path in Zig)
- `nativeServe({ fastRoutes })`: exact `METHOD /path` routes served
  from prebuilt response bytes entirely in Zig — no FFI crossing, no
  JS Request/Response per hit. This fixes the architecture that let
  Bun.serve beat the native server (two FFI crossings + JS objects
  per request vs Bun's native handler objects).
- Measured (VM, external client, 0 errors): sequential keep-alive
  fast route 17.9k/30.3k rps at c=1/10 vs Bun 13.6k/28.4k;
  pipelined depth-20 fast 45.3k/55.5k/50.0k/46.1k at c=1/10/100/500
  vs Bun 40.6k/45.4k/51.8k/32.4k. Bun still wins sequential
  c=100/500, echo, CPU and RSS — full numbers in docs/native.md.
  New `benchmarks/native-server-external.ts` (separate client
  process; the in-process bench understated the native lane).

### Improved — native server optimize wave
- Accept queue (one acceptor, no thundering herd), epoll idle
  keep-alive lane on Linux (2,000 idle connections verified, all
  served; workers default 128 → 32), futex poll-wait instead of JS
  spin-polling, direct nonblocking response write from the FFI
  respond call, poll swap-out (was O(n^2) under the spinlock),
  single-pass header parse, reusable buffers, writev head+body,
  JS request-head/response-head caches.
- Measured (VM, external client): JSON c=10 ~11.5k → ~14-16k rps,
  echo 1KB c=100 ~9.8k → ~14k rps, server CPU 72k requests
  ~9.9s → ~4-5.2s. Bun.serve still wins raw small-JSON throughput
  (~21-25k rps c=10) and RSS — honest numbers in docs/native.md.

### Added — native Zig HTTP/HTTPS server
- The app server is Zig by default: worker threads accept, parse
  HTTP/1.1 (keep-alive, pipelining, chunked), terminate TLS 1.3
  (X25519, AES-128-GCM/ChaCha20-Poly1305, Ed25519/ECDSA-P256 certs,
  ALPN http/1.1) and speak WebSocket frames; unchanged JS handlers
  run through batched FFI. SSE/streaming responses stream chunked.
- `nativeServe` mirrors the Bun.serve shape Yatta uses (fetch,
  websocket open/message/close/ping/pong, upgrade, publish,
  subscribe, requestIP, stop). Fallback always: no binary,
  `YATTA_SERVER=bun`, or an RSA TLS key → Bun.serve, same handler,
  reason logged. `YATTA_SERVER=native-required` refuses fallback;
  `YATTA_TLS_CERT_FILE`/`YATTA_TLS_KEY_FILE` enable HTTPS.
- Honest benchmark (VM, external client): native ~10-12k rps
  JSON at c=10-100 vs Bun.serve ~17-26k — Bun still wins raw
  small-JSON throughput; native wins TLS/parser control.
  `benchmarks/native-server-bench.ts`, numbers in docs/native.md.

### Improved — native lane speed/concurrency/bug-fix wave
- Jobs are a binary heap (pop-due 20k: ~297ms → ~17ms), events a fixed
  ring buffer, vector scores SIMD + multi-threaded, per-subsystem
  locks instead of one global spinlock.
- SHA-256/HMAC dispatch to the hardware lane; new `sha256Many` batch.
- Fixes: job lost when output buffer too small, large cache values
  reported as misses, expired cache entries leaked, borrowed-key map
  corruption on OOM, negative Content-Length accepted.

### Added — native Zig + Drak + BEAT lane (`yatta.js/native`)
- Prebuilt native binaries ship with Yatta — users install no Zig/Drak.
  Zig shared library via Bun FFI (linux/mac/windows, x64+arm64) plus a
  Drak native helper binary; JS fallback twins for every function.
- Routing match, TTL cache, delay-queue jobs, event ring, token-bucket
  rate limit, circuit breaker, backoff, counters/histograms, HTTP
  request-head parse, SHA/HMAC, JSON validate+count, vector scores,
  HTTPS GET (Zig TLS, CA verified), and a native BEAT client
  (cache/metric/publish/job over the BEAT wire, no beat-js needed).
- Docs: docs/native.md. Benchmarks: benchmarks/native-bench.ts.

### Fixed — fresh install / dev / publish
- Scaffold (`yatta new`) now declares `yatta.js` as a dependency; before, a
  fresh app could not resolve the framework and `npm run dev` died.
- Heavy DB drivers (DuckDB, PGlite, libSQL/Turso, SurrealDB SDK + node
  engine) are optional peers, lazy-loaded with a clear install message.
  The `surrealdb` SDK was still a hard dependency statically imported at
  startup, so an install without it crashed `bun dev` with "Cannot find
  package 'surrealdb'" even on SQLite; it now loads only when
  `driver: "surrealdb"` is selected. Fresh `npm install yatta.js`:
  246MB/2min → 48MB/35s.
- `dev` scripts are cross-platform (no `NODE_ENV=` shell prefix; uses
  `.env.development`), so `npm run dev` works on Windows too.
- Scaffold `check` uses local `tsc` (no `bun x tsc` install prompt).
- `prepublishOnly` runs typecheck only; full suite runs in CI, so
  `npm publish` no longer blocks on 2,000+ tests. - Unreleased

> Not yet published to npm. The latest published release is 1.0.6; this entry
> covers everything since 1.0.6. The date is filled in when 1.1.0 is published
> (see [docs/RELEASING.md](docs/RELEASING.md)).

### Fixed (2026-12-19 audit)

- Scaffold no longer proxies telemetry/issues unauthenticated; WebDAV
  requires an admin session by default (`WEBDAV_ALLOW_ANY_USER=1` opts
  back in); shipped OAuth refuses non-allowlisted scopes by default
  (`OAUTH_ALLOWED_SCOPES` to widen, e.g. for `mcp:write`).
- Parallel login/MFA guessing can no longer bypass lockout (attempts are
  reserved before verification); Argon2 concurrency is capped; MFA
  re-enrolment requires the old factor; recovery codes consume once
  under parallel calls; signup enumeration response/timing hardened.
- Rate-limiter lock-chain maps no longer grow forever on forged keys;
  BEAT transport multi-subscribe leak, Raft heartbeat death on error,
  SSE pre-aborted client leak, observe malformed-% 500 fixed.
- Publish workflow fixed (removed nonexistent `build:runtime`, correct
  tarball glob); CI pins Bun 1.5.0; observer trace sampling defaults to
  0.1 in production (`YATTA_TRACES_SAMPLE_RATE`); cache L2 tag index on
  `cache_key`; benchmark latencies from the median run.
- `getSession` resolves session + user in one store lookup (SQL JOIN in
  the SQLite store; optional `findSessionWithUserByTokenHash/ById` on
  `AuthStore`, two-lookup fallback for custom stores). A JWT whose `sid`
  session belongs to a different subject is now refused.
- Realtime cross-transport publish serializes the payload once for both
  the WebSocket envelope and the SSE frame (was once per transport).
- ORM simple-shape SELECT compilation is cached (scalar-equality shapes;
  operator/AND/OR filters keep the full validating compile, errors
  included). Params are still serialized per call.
- Benchmark honesty: 100k requests / 10k warmup / 5 repetitions (was
  20k/3k/3, a ~0.5s window), balanced framework order, non-200 responses
  fail the run, a missing framework fails instead of publishing a
  partial table, dispatch-overhead claim gated on spread, and the
  README no longer claims separations inside run-to-run spread.
  `bun run bench:comparison` reproduces it.

### Added

- **Reliability building blocks** (direction inspired by NestJS's 2026
  first-party packages, implemented Yatta-style): `yatta.js/resilience`
  (timeout/retry/circuit-breaker/bulkhead/fallback), `yatta.js/idempotency`
  (Idempotency-Key middleware, replay + concurrent-duplicate sharing),
  `yatta.js/webhooks` (HMAC sign/verify, retrying sender),
  `yatta.js/http-client` (fetch client, safe-method retries, typed
  errors), `yatta.js/i18n` (interpolation, plurals, negotiation).
  See [docs/reliability.md](docs/reliability.md).
- **Standard Schema validation**: `ctx.json`/`formData` and new
  `ctx.validatedQuery`/`validatedParams` accept Zod/Valibot/ArkType via
  the Standard Schema interface; `HttpError` gains a serialized
  `errorCode`; route-conflict detection (`routeConflictPolicy`);
  HTTP QUERY routes (`api.query`).

- **Multi-database ORM.** One ORM over five embedded drivers — SQLite
  (default, sync), PGlite, Turso (libSQL), DuckDB, and SurrealDB (async) —
  behind a pluggable `DatabaseAdapter` interface. Same schema and calls
  (`insert`, `insertMany`, `findMany`, `updateById`, `deleteById`, `count`,
  `search`, `transaction`, relations, migrations) on every driver; switching
  is a config change (`driver: "pglite" | "turso" | "duckdb" | "surrealdb"`).
  `YattaDB`/`Table`/`QueryBuilder` are generic over the execution mode, so
  SQLite callers keep sync types and async callers are forced by TypeScript
  to `await`. See [docs/adapters.md](docs/adapters.md) and
  [docs/db-comparison.md](docs/db-comparison.md).
- **Cross-adapter data migration.** `migrateDatabase(source, target, schema)`
  (from `yatta.js/db`) copies every table between drivers through the public
  ORM API — FK dependency order, one transaction per table, per-table
  verification, empty-target guard with `--force` wipe + undo restore, and
  same-location/cross-driver refusal guards. CLI form:
  `bun scripts/db-migrate.ts --from sqlite:./app.db --to pglite:./pgdata`.
  See [docs/db-migration.md](docs/db-migration.md).
- **BEAT integration** (`yatta.js/beat`). `createBeat()` uses a
  [BEAT](https://github.com/psrockstar098/BEAT) server as the shared layer
  between Yatta instances: shared L2 cache (`BeatL2CacheStore`), cluster
  event bus (`BeatClusterTransport`), and shared rate limiting on atomic
  counters (`BeatRateLimiter`). The `beat-js` client is an **optional peer
  dependency**, loaded dynamically — Yatta installs and runs without it, and a
  connected client can be injected instead. See
  [docs/beat.md](docs/beat.md) for limits (at-most-once pub/sub, 1 MiB
  values, no SCAN so `clear()` removes only own keys).
- **Reference API + Octri docs.** `examples/reference-api` (health, auth,
  per-user notes CRUD on embedded SQLite, jobs-backed export) with a
  published OpenAPI 3.1 spec, kept in sync with the router by a parity test.
  Generated SDKs, MCP server, and monitoring are available through the
  [Yatta JS Reference API on Octri](https://yatta-js-reference-api-docs.octri.dev).

### Changed

- **Bun 1.5**: engines now require Bun >= 1.5.0; CI, benchmark, and
  publish workflows pin Bun 1.5.0; `@types/bun` 1.5.0. Checked against
  the 1.5 breaking changes: `Bun.serve` development mode is set
  explicitly from `NODE_ENV` (1.5 defaults to production), async test
  assertions are awaited, and no `jest.mock`/`vi.mock` hoisting is used.
- `insertMany` batches on all five drivers (multi-row `VALUES` chunks under
  bind-param limits; one bound-array insert per chunk on SurrealDB), and the
  identity sync after explicit-id inserts is batched to one sync per table.
- Turso, DuckDB, and SurrealDB native drivers are lazy-loaded, so standalone
  binaries and SQLite-only apps boot without them.
- SSE broadcast frames are built once per broadcast instead of per client.
- README rewritten lean, with the five-driver table and honest limits;
  adapter and migration docs rewritten for the five live adapters.
- `typescript` is now an **optional** peer dependency (still `^7`): Bun runs
  the shipped TypeScript directly, so consumers are no longer forced to
  install TypeScript 7 to install Yatta. Install it if you typecheck.

### Fixed

- **Rate-limit concurrency:** the general and auth rate limiters serialize
  judge/record per bucket key. Previously a 50-request concurrent burst on a
  fresh bucket was admitted in full (limit 5), and 50 concurrent login
  failures never engaged lockout.
- **Token race:** `MemoryAuthStore.consumeToken` find+delete is now one
  synchronous step, closing magic-link / reset / verify replay races.
- **`deleteMany` race:** storage `deleteMany` dedupes keys so duplicate
  deletes no longer race each other.
- **Realtime broadcast:** subscribers implementing only `send()` (no
  `writeBytes()`) are no longer silently dropped by broadcast; one throwing
  subscriber no longer starves the rest.
- **Database correctness across drivers:** `in`/`notIn` null semantics pinned
  identically on all five drivers (see Breaking); nullable cursor pagination
  walks every row exactly once in both directions; explicit-id inserts
  advance the sequence; search applies `where` before `limit`; Turso
  transactions are isolated per async context behind a FIFO gate; migration
  `up` functions returning a promise are awaited on async drivers and fail
  loudly on SQLite instead of reporting applied; a failed `createDatabase`
  init retries instead of resolving a dead proxy.
- **Jobs:** terminal job states are terminal — a finished job can no longer
  transition back.
- Concurrent `ctx.json()` calls share one body read; cluster shutdown grace
  (45s) now exceeds the main hard stop and workers are capped at 256.

### Security

- **Pre-hijacking:** first verification via magic link or email-verify now
  revokes any pre-existing password and sessions on the account (same as
  OAuth already did). See Breaking — this is a behavior change.
- Refresh-token grace window closes when the client cannot be positively
  identified; refresh checks session expiry; `completeMfa` checks lockout
  before spending the ticket.
- WebDAV requires a session by default; MCP is off by default
  (`MCP_ENABLED=1` to enable); realtime checks origin; WebSocket authorize
  fails closed.
- Rate limiting keys on the peer address — `X-Forwarded-For` is only honored
  with `trustProxy` — and buckets by route pattern. `::ffff:` IPv4-mapped
  addresses fold into the IPv4 bucket.
- Chunked upload size cap; storage symlink containment; signed-URL v2 uses a
  length-prefixed payload; JWT secret length floor, safe-integer `sub`, and
  `exp == now` is rejected; `apiKeys.list` strips `keyHash`.
- **OAuth consent:** `/oauth/authorize` now renders a consent page by
  default; approval is a POST with a single-use token bound to user, client,
  and the exact request parameters. Mark first-party clients
  `trusted: true` (or pass `trustedClients` / an `approve` hook) to skip it;
  `requireConsent: false` restores the old auto-approve behaviour.
- **Realtime topics:** private-looking topics (`user:<other>`, `admin`,
  `private:`, `dm:`, …) are refused by default on WebSocket and SSE; the
  shipped `/realtime` endpoint is allowlist-only. Declare public topics with
  `authorize.publicTopics` / `REALTIME_PUBLIC_TOPICS`, or opt out with
  `allowAnyTopic` / `REALTIME_ALLOW_ANY_TOPIC=1`.
- **MCP write gate:** when MCP is enabled, any signed-in user can read, but
  write tools require the `admin` role or an `mcp:write`/`mcp:admin` scope
  (`MCP_ALLOW_WRITE_FOR_ALL=1` opts out, `MCP_REQUIRE_ADMIN=1` also gates
  reads).
- **Passkey enrolment** is bound to the authenticated session: registration
  calls take the request, the session user must match, the challenge must
  finish in the same session, and recent authentication is required by
  default (`passkeys.allowUnboundRegistration` /
  `passkeys.requireRecentAuth: false` opt out).
- **Refresh rotation is atomic:** stores implement `rotateSession`
  compare-and-swap on version + token hash; the loser of a rotation race
  re-reads and is judged by the grace/replay rules. Session schemas gained
  `previousRefreshTokenHash`, `rotatedAt`, `deviceId`, and `deviceName`
  (auto-migrated on existing databases).
- **Fleet workers** no longer inherit the full `process.env`; they receive
  an allowlist (plus `STORAGE_SECRET`, which fleet signing needs). Extend it
  with `SchedulerOptions.envAllowlist` or `YATTA_FLEET_ENV_ALLOW`.
- **`NODE_ENV` fails closed:** unset or unknown is production-like; dev
  surfaces (observe dashboard, terminal mail, ephemeral secrets, hot
  reload, unverified sessions) need explicit `NODE_ENV=development` or
  `test`. Booting with no env now requires `AUTH_SECRET`/`STORAGE_SECRET`.
- **DoH / WebFinger rate limits:** per-IP limits by default (DoH 120/min,
  WebFinger 30/min, keyed on peer address) with `429` + `Retry-After`;
  tune or disable via `options.rateLimit`.
- **BEAT tag index:** live-server proof found the tag-index TTL could
  shrink below earlier members and drop them from `invalidateTags`; the
  index now only extends, and becomes permanent when a permanent member is
  added.

### Breaking / migration notes

- **Magic-link / email-verify revokes pre-existing credentials.** If an
  account was created with a password (or has live sessions) and then
  verifies for the first time through a magic link or email verification,
  that password and those sessions are revoked. This closes an account
  pre-hijacking hole; affected users sign in again and set a new password.
- **`in` / `notIn` with `null`:** `where: { col: { in: [1, null] } }` now
  compiles to `IN (…) OR IS NULL`, and `notIn: [1, null]` to
  `NOT IN (…) AND IS NOT NULL`, identically on all five drivers. Queries that
  relied on SQL's default null-dropping `IN` behavior will return the null
  rows they asked for.
- **Defaults tightened:** WebDAV now requires a session and MCP is off
  unless `MCP_ENABLED=1`. Rate limiting ignores `X-Forwarded-For` unless
  `trustProxy` is set — behind a proxy without it, all clients share the
  proxy's bucket. Invalid/empty `where` operators and empty-where `upsert`
  now throw instead of being silently accepted.
- **Secure defaults above are behaviour changes:** OAuth clients that
  expected an immediate 302 from `GET /oauth/authorize` now get a consent
  page unless marked trusted; apps using undeclared realtime topics on the
  default endpoint must declare them public; passkey registration calls
  must pass the authenticated request and enrolment more than 10 minutes
  after login needs re-authentication; `bun src/main.ts` with no
  `NODE_ENV` refuses to boot without production secrets (set
  `NODE_ENV=development` locally — the `dev` script already does); fleet
  workers reading host secrets from `process.env` must allowlist them.
- **`beat-js` is not on npm yet.** The BEAT integration's optional peer
  cannot be installed from the registry; install it from the BEAT repo
  (`bun add ./path/to/BEAT/sdk/js`) or inject a connected client via
  `createBeat({ client })`. Everything else in Yatta works without it.
- **Async drivers return promises.** SQLite stays fully sync and unchanged.
  With `driver: "pglite" | "turso" | "duckdb" | "surrealdb"`,
  `createDatabase` and every table/query call return a `Promise` — `await`
  them. TypeScript enforces this via the mode generic.
- Requires Bun >= 1.5.0 (raised from 1.4.0).

## [1.0.6] - 2026-11

Last release published to npm before 1.1.0. See the git history
(`perf(1.0.6)`, `fix(1.0.6)` commits) for its contents; this changelog starts
with 1.1.0.
