# Yatta Benchmarks

> Last run: `2026-12-19T10:30:42Z` · commit [`635fced`](https://github.com/psrockstar098/yatta.js/commit/635fcedda94cb9f28bd3ea82a5376fb5bd1acce2) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 93.5 ms
  • End-to-End Runtime Task Cost    : 0.0298 ms/op
  • Peak RSS Memory        : 222.5 MB
  • RSS Heap Memory             : 97.79 MB
  • Raw Worker IPC Round-Trip      : 0.0243 ms/op
  • Scheduler + Graph Overhead     : 0.0055 ms/op
  • Settled Cooldown RSS   : 182.4 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.51 MB
  • Worker Fleet Event Loop Lag : 10.16 ms (Zero event-loop freezing ⚡)
```

## Framework comparison

Head-to-head HTTP throughput: one `GET /json` route per framework,
100,000 requests at 100 concurrent closed-loop fetch workers, after 10,000 warmup.
Each framework is measured in its own process, five times, and the median is
reported. All frameworks run under Bun; Express/Fastify/Koa via Bun Node-compat,
not Node. Bare single-route dispatch only; the load client shares the CI runner.
`Spread` is how far apart a framework's own runs were — if two
frameworks are within each other's spread, the data does not separate them.

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      60,668 |     1.00x |     6% | 1.66ms | 2.74ms | 3.89ms |
| Raw Bun   |      48,568 |     0.80x |    18% | 1.84ms | 4.05ms | 4.23ms |
| Hono      |      57,695 |     0.95x |    13% | 1.57ms | 3.70ms | 4.04ms |
| Elysia    |      55,660 |     0.92x |     6% | 1.63ms | 3.79ms | 3.97ms |
| Express   |      36,400 |     0.60x |    20% | 2.69ms | 4.41ms | 5.26ms |
| Fastify   |      48,026 |     0.79x |     8% | 2.14ms | 3.22ms | 4.50ms |
| Koa       |      42,065 |     0.69x |     5% | 2.41ms | 3.74ms | 4.49ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.9 ms |               10,553 |       0.46 |       0.48 |       0.48 |       0.48 |
|         100 |     0.8 ms |              120,484 |       0.26 |       0.52 |       0.53 |       0.53 |
|         500 |     1.5 ms |              325,394 |       0.77 |       0.93 |       0.95 |       0.98 |
|        1000 |     3.0 ms |              336,124 |       1.54 |       2.26 |       2.28 |       2.30 |
|        5000 |    21.9 ms |              228,443 |      10.86 |      16.07 |      16.08 |      16.08 |
|       10000 |    51.9 ms |              192,752 |      24.07 |      42.99 |      43.82 |      44.00 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.4 ms |            185,476 |     2.31 |     3.12 |     3.80 |       4.10 |     4.10 |
|        5000 |   18.5 ms |            270,081 |     8.12 |    13.05 |    13.54 |      13.55 |    13.55 |
|       10000 |   38.8 ms |            257,703 |    21.11 |    31.76 |    32.45 |      32.52 |    32.52 |
|       25000 |   91.7 ms |            272,676 |    47.74 |    72.24 |    75.27 |      75.50 |    75.50 |
|       50000 |  171.0 ms |            292,379 |    85.94 |   138.48 |   147.44 |     147.69 |   147.70 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.8 ms |            102,386 |     4.79 |     6.62 |     7.38 |       7.65 |     7.65 |
|        5000 |   32.6 ms |            153,195 |    17.49 |    26.57 |    27.46 |      27.51 |    27.52 |
|       10000 |   66.8 ms |            149,798 |    36.89 |    57.19 |    59.36 |      59.51 |    59.52 |
|       25000 |  241.1 ms |            103,676 |   110.39 |   212.67 |   226.07 |     226.42 |   226.66 |
|       50000 |  397.0 ms |            125,935 |   220.65 |   346.51 |   371.34 |     372.27 |   372.32 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   17.7 ms |             56,647 |     8.88 |    14.98 |    16.56 |      16.79 |    16.79 |
|        5000 |   83.1 ms |             60,134 |    45.71 |    73.45 |    80.00 |      81.22 |    81.32 |
|       10000 |  147.0 ms |             68,045 |    72.25 |   125.84 |   142.03 |     143.25 |   143.42 |

## Full logs

<details>
<summary>Worker runtime deep profile (full log)</summary>

```

=======================================================
   🚀 YATTA WORKER RUNTIME — DEEP PROFILE & STRESS TEST
=======================================================

[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
[1] Layer Overhead Decomposition (Micro-benchmarking 2,000 calls each):
  • Raw Worker IPC Round-Trip      : 0.0243 ms/op
  • End-to-End Runtime Task Cost    : 0.0298 ms/op
  • Scheduler + Graph Overhead     : 0.0055 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.9 ms |               10,553 |       0.46 |       0.48 |       0.48 |       0.48 |
|         100 |     0.8 ms |              120,484 |       0.26 |       0.52 |       0.53 |       0.53 |
|         500 |     1.5 ms |              325,394 |       0.77 |       0.93 |       0.95 |       0.98 |
|        1000 |     3.0 ms |              336,124 |       1.54 |       2.26 |       2.28 |       2.30 |
|        5000 |    21.9 ms |              228,443 |      10.86 |      16.07 |      16.08 |      16.08 |
|       10000 |    51.9 ms |              192,752 |      24.07 |      42.99 |      43.82 |      44.00 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.16 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 97.79 MB
  • V8/JSC Heap Used             : 13.51 MB

=======================================================
   ✅ BENCHMARK COMPLETE
=======================================================

```
</details>

<details>
<summary>Topology & tail tuning (full log)</summary>

```

=======================================================
   🧪 YATTA WORKER RUNTIME — TOPOLOGY & TAIL TUNING    
=======================================================

[1] Hardware Topology Matrix Sweep (10,000 tasks on 2 physical cores):
| Configuration | Threads | Duration  | Throughput (ops/s) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) |
|:--------------|:-------:|:---------:|:------------------:|:--------:|:--------:|:--------:|:--------:|
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 1 IO  |       2 |   58.1 ms |            172,005 |    27.94 |    45.63 |    46.42 |    46.82 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   44.2 ms |            225,991 |    22.80 |    32.28 |    33.01 |    33.07 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   31.1 ms |            321,071 |    15.05 |    23.21 |    23.84 |    23.95 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   38.9 ms |            257,134 |    19.63 |    31.40 |    31.84 |    31.86 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 93.5 ms
  • Peak Throughput Rate       : 267,490 ops/sec
  • Latency Distribution       : p50: 49.28ms | p90: 73.11ms | p99: 74.71ms | p99.9: 74.76ms | Max: 74.78ms
  • Memory (RSS)               : Baseline: 109.6 MB | Peak: 133.0 MB | Cooldown: 105.0 MB

=======================================================
   ✅ TUNING BENCHMARK COMPLETE
=======================================================

```
</details>

<details>
<summary>Comprehensive workload benchmark (full log)</summary>

```

=========================================================================
   🚀 YATTA WORKER RUNTIME — MULTI-WORKLOAD & DEEP STRESS BENCHMARK     
=========================================================================

[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
📊 [WORKLOAD 1] Zero-Delay FastPing (IPC & Scheduler Baseline):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.4 ms |            185,476 |     2.31 |     3.12 |     3.80 |       4.10 |     4.10 |
|        5000 |   18.5 ms |            270,081 |     8.12 |    13.05 |    13.54 |      13.55 |    13.55 |
|       10000 |   38.8 ms |            257,703 |    21.11 |    31.76 |    32.45 |      32.52 |    32.52 |
|       25000 |   91.7 ms |            272,676 |    47.74 |    72.24 |    75.27 |      75.50 |    75.50 |
|       50000 |  171.0 ms |            292,379 |    85.94 |   138.48 |   147.44 |     147.69 |   147.70 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.8 ms |            102,386 |     4.79 |     6.62 |     7.38 |       7.65 |     7.65 |
|        5000 |   32.6 ms |            153,195 |    17.49 |    26.57 |    27.46 |      27.51 |    27.52 |
|       10000 |   66.8 ms |            149,798 |    36.89 |    57.19 |    59.36 |      59.51 |    59.52 |
|       25000 |  241.1 ms |            103,676 |   110.39 |   212.67 |   226.07 |     226.42 |   226.66 |
|       50000 |  397.0 ms |            125,935 |   220.65 |   346.51 |   371.34 |     372.27 |   372.32 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   17.7 ms |             56,647 |     8.88 |    14.98 |    16.56 |      16.79 |    16.79 |
|        5000 |   83.1 ms |             60,134 |    45.71 |    73.45 |    80.00 |      81.22 |    81.32 |
|       10000 |  147.0 ms |             68,045 |    72.25 |   125.84 |   142.03 |     143.25 |   143.42 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 222.5 MB
  • Settled Cooldown RSS   : 182.4 MB (Clean GC release)

=========================================================================
   ✅ COMPREHENSIVE WORKLOAD BENCHMARK COMPLETE
=========================================================================

```
</details>

<details>
<summary>Framework comparison (full log)</summary>

```

=======================================================
   YATTA vs EXPRESS vs FASTIFY vs HONO vs ELYSIA vs KOA
=======================================================

Route:  GET /json
Load:   100,000 requests, 100 concurrent closed-loop fetch workers
Method: one process per framework, 5 repetitions each, median reported.
All frameworks run under Bun; Express/Fastify/Koa via Bun's Node-compat HTTP server, not Node.
Bare single-route dispatch only — no auth/db/middleware. Client shares the runner.

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      60,668 |     1.00x |     6% | 1.66ms | 2.74ms | 3.89ms |
| Raw Bun   |      48,568 |     0.80x |    18% | 1.84ms | 4.05ms | 4.23ms |
| Hono      |      57,695 |     0.95x |    13% | 1.57ms | 3.70ms | 4.04ms |
| Elysia    |      55,660 |     0.92x |     6% | 1.63ms | 3.79ms | 3.97ms |
| Express   |      36,400 |     0.60x |    20% | 2.69ms | 4.41ms | 5.26ms |
| Fastify   |      48,026 |     0.79x |     8% | 2.14ms | 3.22ms | 4.50ms |
| Koa       |      42,065 |     0.69x |     5% | 2.41ms | 3.74ms | 4.49ms |

  Yatta dispatch adds about -4.1µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 20%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
