# Yatta Benchmarks

> Last run: `2026-12-19T10:36:08Z` · commit [`372a9e3`](https://github.com/psrockstar098/yatta.js/commit/372a9e3633ad00d8eb3e2389e4cc1e93f7ebe4fe) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 116.2 ms
  • End-to-End Runtime Task Cost    : 0.0447 ms/op
  • Peak RSS Memory        : 211.3 MB
  • RSS Heap Memory             : 76.93 MB
  • Raw Worker IPC Round-Trip      : 0.0317 ms/op
  • Scheduler + Graph Overhead     : 0.0130 ms/op
  • Settled Cooldown RSS   : 133.1 MB (Clean GC release)
  • V8/JSC Heap Used             : 9.40 MB
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      43,036 |     1.00x |    10% | 2.05ms | 3.86ms | 4.34ms |
| Raw Bun   |      53,216 |     1.24x |    10% | 1.79ms | 3.41ms | 4.77ms |
| Hono      |      47,053 |     1.09x |    14% | 2.03ms | 3.63ms | 4.13ms |
| Elysia    |      48,558 |     1.13x |    10% | 1.90ms | 3.25ms | 4.77ms |
| Express   |      16,754 |     0.39x |    10% | 5.47ms | 9.54ms | 10.60ms |
| Fastify   |      23,465 |     0.55x |    23% | 3.65ms | 7.31ms | 8.12ms |
| Koa       |      17,633 |     0.41x |     9% | 5.12ms | 9.42ms | 10.14ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               13,083 |       0.34 |       0.38 |       0.38 |       0.38 |
|         100 |     1.2 ms |               80,658 |       0.48 |       0.83 |       0.84 |       0.84 |
|         500 |     2.3 ms |              219,241 |       1.00 |       1.64 |       1.73 |       1.78 |
|        1000 |     4.5 ms |              224,580 |       2.00 |       2.76 |       2.90 |       2.95 |
|        5000 |    29.1 ms |              171,851 |      15.73 |      20.49 |      20.54 |      20.58 |
|       10000 |    53.7 ms |              186,092 |      26.32 |      43.27 |      44.44 |      44.46 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.5 ms |            117,389 |     3.79 |     5.33 |     6.39 |       6.73 |     6.73 |
|        5000 |   27.4 ms |            182,599 |    11.62 |    20.07 |    20.55 |      20.63 |    20.63 |
|       10000 |   43.8 ms |            228,304 |    22.75 |    34.84 |    35.51 |      35.61 |    35.62 |
|       25000 |  104.2 ms |            239,998 |    53.99 |    76.50 |    80.80 |      81.01 |    81.01 |
|       50000 |  202.7 ms |            246,625 |   101.26 |   157.25 |   168.60 |     169.15 |   169.17 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.5 ms |             79,735 |     6.00 |     9.22 |    10.87 |      11.18 |    11.18 |
|        5000 |   36.4 ms |            137,518 |    18.32 |    28.71 |    29.70 |      29.76 |    29.76 |
|       10000 |  103.4 ms |             96,674 |    57.25 |    90.13 |    93.44 |      93.54 |    93.56 |
|       25000 |  232.9 ms |            107,364 |   125.03 |   200.91 |   212.09 |     212.88 |   213.15 |
|       50000 |  461.4 ms |            108,372 |   236.53 |   396.93 |   422.07 |     423.07 |   423.10 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   26.8 ms |             37,371 |    13.73 |    22.98 |    25.42 |      25.75 |    25.75 |
|        5000 |  103.2 ms |             48,453 |    51.26 |    90.25 |    99.33 |     100.23 |   100.30 |
|       10000 |  217.4 ms |             46,000 |   105.56 |   191.41 |   207.03 |     212.27 |   212.57 |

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
  • Raw Worker IPC Round-Trip      : 0.0317 ms/op
  • End-to-End Runtime Task Cost    : 0.0447 ms/op
  • Scheduler + Graph Overhead     : 0.0130 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               13,083 |       0.34 |       0.38 |       0.38 |       0.38 |
|         100 |     1.2 ms |               80,658 |       0.48 |       0.83 |       0.84 |       0.84 |
|         500 |     2.3 ms |              219,241 |       1.00 |       1.64 |       1.73 |       1.78 |
|        1000 |     4.5 ms |              224,580 |       2.00 |       2.76 |       2.90 |       2.95 |
|        5000 |    29.1 ms |              171,851 |      15.73 |      20.49 |      20.54 |      20.58 |
|       10000 |    53.7 ms |              186,092 |      26.32 |      43.27 |      44.44 |      44.46 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 76.93 MB
  • V8/JSC Heap Used             : 9.40 MB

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
| 1 CPU + 1 IO  |       2 |   55.6 ms |            180,011 |    26.82 |    42.83 |    43.23 |    43.33 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   44.3 ms |            225,631 |    22.86 |    33.89 |    34.10 |    34.14 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   46.4 ms |            215,435 |    23.64 |    38.46 |    39.43 |    39.68 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   37.4 ms |            267,414 |    18.01 |    29.13 |    29.44 |    29.56 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 116.2 ms
  • Peak Throughput Rate       : 215,111 ops/sec
  • Latency Distribution       : p50: 55.38ms | p90: 92.19ms | p99: 95.08ms | p99.9: 95.24ms | Max: 95.26ms
  • Memory (RSS)               : Baseline: 100.4 MB | Peak: 131.5 MB | Cooldown: 105.3 MB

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
|        1000 |    8.5 ms |            117,389 |     3.79 |     5.33 |     6.39 |       6.73 |     6.73 |
|        5000 |   27.4 ms |            182,599 |    11.62 |    20.07 |    20.55 |      20.63 |    20.63 |
|       10000 |   43.8 ms |            228,304 |    22.75 |    34.84 |    35.51 |      35.61 |    35.62 |
|       25000 |  104.2 ms |            239,998 |    53.99 |    76.50 |    80.80 |      81.01 |    81.01 |
|       50000 |  202.7 ms |            246,625 |   101.26 |   157.25 |   168.60 |     169.15 |   169.17 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.5 ms |             79,735 |     6.00 |     9.22 |    10.87 |      11.18 |    11.18 |
|        5000 |   36.4 ms |            137,518 |    18.32 |    28.71 |    29.70 |      29.76 |    29.76 |
|       10000 |  103.4 ms |             96,674 |    57.25 |    90.13 |    93.44 |      93.54 |    93.56 |
|       25000 |  232.9 ms |            107,364 |   125.03 |   200.91 |   212.09 |     212.88 |   213.15 |
|       50000 |  461.4 ms |            108,372 |   236.53 |   396.93 |   422.07 |     423.07 |   423.10 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   26.8 ms |             37,371 |    13.73 |    22.98 |    25.42 |      25.75 |    25.75 |
|        5000 |  103.2 ms |             48,453 |    51.26 |    90.25 |    99.33 |     100.23 |   100.30 |
|       10000 |  217.4 ms |             46,000 |   105.56 |   191.41 |   207.03 |     212.27 |   212.57 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 211.3 MB
  • Settled Cooldown RSS   : 133.1 MB (Clean GC release)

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
| Yatta     |      43,036 |     1.00x |    10% | 2.05ms | 3.86ms | 4.34ms |
| Raw Bun   |      53,216 |     1.24x |    10% | 1.79ms | 3.41ms | 4.77ms |
| Hono      |      47,053 |     1.09x |    14% | 2.03ms | 3.63ms | 4.13ms |
| Elysia    |      48,558 |     1.13x |    10% | 1.90ms | 3.25ms | 4.77ms |
| Express   |      16,754 |     0.39x |    10% | 5.47ms | 9.54ms | 10.60ms |
| Fastify   |      23,465 |     0.55x |    23% | 3.65ms | 7.31ms | 8.12ms |
| Koa       |      17,633 |     0.41x |     9% | 5.12ms | 9.42ms | 10.14ms |

  Yatta dispatch adds about 4.4µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 23%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
