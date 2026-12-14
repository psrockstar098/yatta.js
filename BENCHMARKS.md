# Yatta Benchmarks

> Last run: `2026-12-14T13:50:25Z` · commit [`2ae4e19`](https://github.com/psrockstar098/yatta.js/commit/2ae4e199d95f43ab5e1ca346e8cbe8136447977f) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 123.4 ms
  • End-to-End Runtime Task Cost    : 0.0419 ms/op
  • Peak RSS Memory        : 137.2 MB
  • RSS Heap Memory             : 74.58 MB
  • Raw Worker IPC Round-Trip      : 0.0346 ms/op
  • Scheduler + Graph Overhead     : 0.0073 ms/op
  • Settled Cooldown RSS   : 83.7 MB (Clean GC release)
  • V8/JSC Heap Used             : 9.45 MB
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)
```

## Framework comparison

Head-to-head HTTP throughput: one `GET /json` route per framework,
20,000 requests at 100 concurrent connections (keep-alive).
Each framework is measured in its own process, three times, and the median is
reported. `Spread` is how far apart a framework's own runs were — if two
frameworks are within each other's spread, the data does not separate them.

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      49,196 |     1.00x |    29% | 1.92ms | 3.37ms | 4.16ms |
| Raw Bun   |      47,423 |     0.96x |    19% | 2.00ms | 3.74ms | 3.92ms |
| Hono      |      46,954 |     0.95x |    18% | 1.83ms | 3.38ms | 4.20ms |
| Elysia    |      47,127 |     0.96x |     8% | 1.80ms | 3.71ms | 4.73ms |
| Express   |      15,533 |     0.32x |     6% | 5.50ms | 9.92ms | 11.16ms |
| Fastify   |      20,883 |     0.42x |     8% | 4.23ms | 7.83ms | 8.66ms |
| Koa       |      16,446 |     0.33x |    11% | 7.02ms | 9.87ms | 11.06ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               13,618 |       0.43 |       0.46 |       0.46 |       0.46 |
|         100 |     2.2 ms |               45,911 |       0.49 |       1.09 |       1.21 |       1.21 |
|         500 |     5.1 ms |               98,271 |       1.83 |       4.13 |       4.54 |       4.73 |
|        1000 |     5.4 ms |              184,796 |       2.57 |       3.33 |       3.45 |       3.77 |
|        5000 |    40.7 ms |              122,746 |      24.10 |      30.71 |      31.35 |      31.41 |
|       10000 |    67.7 ms |              147,696 |      38.68 |      51.70 |      54.88 |      55.14 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.6 ms |            115,704 |     3.70 |     5.52 |     6.87 |       7.25 |     7.25 |
|        5000 |   22.7 ms |            220,074 |    10.48 |    15.17 |    15.71 |      15.72 |    15.73 |
|       10000 |   45.6 ms |            219,464 |    22.81 |    36.31 |    36.92 |      37.02 |    37.02 |
|       25000 |   99.8 ms |            250,624 |    50.98 |    77.89 |    79.32 |      79.41 |    79.43 |
|       50000 |  211.1 ms |            236,878 |   110.60 |   166.02 |   177.47 |     177.78 |   177.78 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.6 ms |             79,464 |     6.43 |     9.67 |    11.21 |      11.58 |    11.58 |
|        5000 |   42.2 ms |            118,467 |    18.88 |    33.23 |    34.37 |      34.40 |    34.41 |
|       10000 |  101.5 ms |             98,557 |    52.97 |    84.33 |    87.19 |      87.26 |    87.27 |
|       25000 |  248.9 ms |            100,449 |   135.55 |   214.56 |   225.58 |     226.21 |   226.27 |
|       50000 |  512.0 ms |             97,664 |   267.08 |   436.94 |   475.48 |     476.43 |   476.50 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   25.2 ms |             39,692 |    13.29 |    21.79 |    23.78 |      24.14 |    24.14 |
|        5000 |  111.7 ms |             44,770 |    50.71 |    89.21 |    97.11 |     108.06 |   108.20 |
|       10000 |  214.6 ms |             46,607 |   104.67 |   187.71 |   206.38 |     209.52 |   209.80 |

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
  • Raw Worker IPC Round-Trip      : 0.0346 ms/op
  • End-to-End Runtime Task Cost    : 0.0419 ms/op
  • Scheduler + Graph Overhead     : 0.0073 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               13,618 |       0.43 |       0.46 |       0.46 |       0.46 |
|         100 |     2.2 ms |               45,911 |       0.49 |       1.09 |       1.21 |       1.21 |
|         500 |     5.1 ms |               98,271 |       1.83 |       4.13 |       4.54 |       4.73 |
|        1000 |     5.4 ms |              184,796 |       2.57 |       3.33 |       3.45 |       3.77 |
|        5000 |    40.7 ms |              122,746 |      24.10 |      30.71 |      31.35 |      31.41 |
|       10000 |    67.7 ms |              147,696 |      38.68 |      51.70 |      54.88 |      55.14 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 74.58 MB
  • V8/JSC Heap Used             : 9.45 MB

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
| 1 CPU + 1 IO  |       2 |   60.6 ms |            164,930 |    26.98 |    41.79 |    44.18 |    45.83 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   48.1 ms |            208,020 |    23.83 |    35.62 |    35.81 |    36.17 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   46.1 ms |            216,892 |    21.61 |    34.22 |    35.29 |    36.70 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   42.1 ms |            237,453 |    21.29 |    31.63 |    31.98 |    32.03 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 123.4 ms
  • Peak Throughput Rate       : 202,622 ops/sec
  • Latency Distribution       : p50: 59.42ms | p90: 94.39ms | p99: 94.59ms | p99.9: 94.62ms | Max: 94.63ms
  • Memory (RSS)               : Baseline: 105.9 MB | Peak: 131.4 MB | Cooldown: 105.1 MB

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
|        1000 |    8.6 ms |            115,704 |     3.70 |     5.52 |     6.87 |       7.25 |     7.25 |
|        5000 |   22.7 ms |            220,074 |    10.48 |    15.17 |    15.71 |      15.72 |    15.73 |
|       10000 |   45.6 ms |            219,464 |    22.81 |    36.31 |    36.92 |      37.02 |    37.02 |
|       25000 |   99.8 ms |            250,624 |    50.98 |    77.89 |    79.32 |      79.41 |    79.43 |
|       50000 |  211.1 ms |            236,878 |   110.60 |   166.02 |   177.47 |     177.78 |   177.78 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.6 ms |             79,464 |     6.43 |     9.67 |    11.21 |      11.58 |    11.58 |
|        5000 |   42.2 ms |            118,467 |    18.88 |    33.23 |    34.37 |      34.40 |    34.41 |
|       10000 |  101.5 ms |             98,557 |    52.97 |    84.33 |    87.19 |      87.26 |    87.27 |
|       25000 |  248.9 ms |            100,449 |   135.55 |   214.56 |   225.58 |     226.21 |   226.27 |
|       50000 |  512.0 ms |             97,664 |   267.08 |   436.94 |   475.48 |     476.43 |   476.50 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   25.2 ms |             39,692 |    13.29 |    21.79 |    23.78 |      24.14 |    24.14 |
|        5000 |  111.7 ms |             44,770 |    50.71 |    89.21 |    97.11 |     108.06 |   108.20 |
|       10000 |  214.6 ms |             46,607 |   104.67 |   187.71 |   206.38 |     209.52 |   209.80 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 137.2 MB
  • Settled Cooldown RSS   : 83.7 MB (Clean GC release)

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
Load:   20,000 requests, 100 concurrent, keep-alive
Method: one process per framework, 3 repetitions each, median reported

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      49,196 |     1.00x |    29% | 1.92ms | 3.37ms | 4.16ms |
| Raw Bun   |      47,423 |     0.96x |    19% | 2.00ms | 3.74ms | 3.92ms |
| Hono      |      46,954 |     0.95x |    18% | 1.83ms | 3.38ms | 4.20ms |
| Elysia    |      47,127 |     0.96x |     8% | 1.80ms | 3.71ms | 4.73ms |
| Express   |      15,533 |     0.32x |     6% | 5.50ms | 9.92ms | 11.16ms |
| Fastify   |      20,883 |     0.42x |     8% | 4.23ms | 7.83ms | 8.66ms |
| Koa       |      16,446 |     0.33x |    11% | 7.02ms | 9.87ms | 11.06ms |

  Yatta dispatch adds about -0.8µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: Yatta's own spread is 29%, so differences smaller
  than that are not resolved by this benchmark. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
