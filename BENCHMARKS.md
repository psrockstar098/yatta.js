# Yatta Benchmarks

> Last run: `2026-11-29T14:42:50Z` · commit [`3ec8de5`](https://github.com/psrockstar098/yatta.js/commit/3ec8de56a74d03df265f4c8fb74dcfff79054f90) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 66.0 ms
  • End-to-End Runtime Task Cost    : 0.0220 ms/op
  • Peak RSS Memory        : 223.5 MB
  • RSS Heap Memory             : 77.91 MB
  • Raw Worker IPC Round-Trip      : 0.0186 ms/op
  • Scheduler + Graph Overhead     : 0.0034 ms/op
  • Settled Cooldown RSS   : 87.5 MB (Clean GC release)
  • V8/JSC Heap Used             : 1.66 MB
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)
```

## Framework comparison

Head-to-head HTTP throughput: one `GET /json` route per framework,
20,000 requests at 100 concurrent connections (keep-alive).
Each framework is measured in its own process, three times, and the median is
reported. `Spread` is how far apart a framework's own runs were — if two
frameworks are within each other's spread, the data does not separate them.

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      69,239 |     1.00x |    13% | 1.50ms | 2.97ms | 3.36ms |
| Raw Bun   |      55,921 |     0.81x |     6% | 1.59ms | 3.46ms | 3.55ms |
| Hono      |      68,260 |     0.99x |    12% | 1.30ms | 2.09ms | 2.88ms |
| Elysia    |      63,685 |     0.92x |    30% | 1.38ms | 3.18ms | 3.39ms |
| Express   |      37,919 |     0.55x |     4% | 2.57ms | 4.63ms | 6.32ms |
| Fastify   |      47,848 |     0.69x |     2% | 2.05ms | 3.46ms | 5.46ms |
| Koa       |      38,901 |     0.56x |    20% | 2.72ms | 4.08ms | 5.66ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               15,919 |       0.26 |       0.28 |       0.28 |       0.28 |
|         100 |     0.7 ms |              152,593 |       0.17 |       0.42 |       0.45 |       0.45 |
|         500 |     1.1 ms |              445,218 |       0.55 |       0.88 |       0.91 |       0.94 |
|        1000 |     2.5 ms |              396,120 |       1.08 |       1.71 |       1.76 |       1.78 |
|        5000 |    14.2 ms |              352,488 |       6.74 |      10.16 |      10.18 |      10.19 |
|       10000 |    27.5 ms |              364,019 |      12.83 |      20.19 |      21.60 |      21.61 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.6 ms |            216,256 |     1.99 |     2.77 |     3.62 |       3.81 |     3.81 |
|        5000 |   13.2 ms |            380,205 |     5.48 |     8.93 |     9.27 |       9.28 |     9.28 |
|       10000 |   29.4 ms |            339,813 |    15.91 |    23.91 |    24.37 |      24.43 |    24.43 |
|       25000 |   67.3 ms |            371,499 |    30.08 |    49.87 |    52.48 |      52.55 |    52.56 |
|       50000 |  117.1 ms |            427,128 |    58.02 |    90.19 |    96.24 |      96.60 |    96.60 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.5 ms |            134,222 |     3.72 |     5.66 |     6.38 |       6.67 |     6.67 |
|        5000 |   27.5 ms |            182,098 |    12.46 |    21.57 |    22.24 |      22.28 |    22.29 |
|       10000 |   66.1 ms |            151,383 |    34.32 |    56.46 |    58.11 |      58.17 |    58.17 |
|       25000 |  183.8 ms |            136,033 |    92.91 |   155.07 |   171.91 |     172.14 |   172.17 |
|       50000 |  330.6 ms |            151,221 |   193.20 |   289.70 |   310.93 |     311.65 |   311.70 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.7 ms |             59,926 |     9.78 |    14.56 |    15.85 |      16.05 |    16.05 |
|        5000 |   66.1 ms |             75,681 |    36.94 |    57.53 |    61.99 |      62.89 |    62.98 |
|       10000 |  135.6 ms |             73,767 |    69.79 |   118.71 |   131.15 |     132.41 |   132.59 |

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
  • Raw Worker IPC Round-Trip      : 0.0186 ms/op
  • End-to-End Runtime Task Cost    : 0.0220 ms/op
  • Scheduler + Graph Overhead     : 0.0034 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               15,919 |       0.26 |       0.28 |       0.28 |       0.28 |
|         100 |     0.7 ms |              152,593 |       0.17 |       0.42 |       0.45 |       0.45 |
|         500 |     1.1 ms |              445,218 |       0.55 |       0.88 |       0.91 |       0.94 |
|        1000 |     2.5 ms |              396,120 |       1.08 |       1.71 |       1.76 |       1.78 |
|        5000 |    14.2 ms |              352,488 |       6.74 |      10.16 |      10.18 |      10.19 |
|       10000 |    27.5 ms |              364,019 |      12.83 |      20.19 |      21.60 |      21.61 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 77.91 MB
  • V8/JSC Heap Used             : 1.66 MB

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
| 1 CPU + 1 IO  |       2 |   29.5 ms |            339,360 |    13.78 |    21.27 |    22.66 |    22.74 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   31.2 ms |            320,276 |    15.34 |    19.49 |    19.57 |    19.58 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   20.6 ms |            484,594 |     9.45 |    15.71 |    16.28 |    16.61 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   29.0 ms |            345,102 |    14.07 |    21.96 |    22.05 |    22.06 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 66.0 ms
  • Peak Throughput Rate       : 378,647 ops/sec
  • Latency Distribution       : p50: 32.84ms | p90: 51.63ms | p99: 52.11ms | p99.9: 52.14ms | Max: 52.14ms
  • Memory (RSS)               : Baseline: 103.4 MB | Peak: 135.4 MB | Cooldown: 104.6 MB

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
|        1000 |    4.6 ms |            216,256 |     1.99 |     2.77 |     3.62 |       3.81 |     3.81 |
|        5000 |   13.2 ms |            380,205 |     5.48 |     8.93 |     9.27 |       9.28 |     9.28 |
|       10000 |   29.4 ms |            339,813 |    15.91 |    23.91 |    24.37 |      24.43 |    24.43 |
|       25000 |   67.3 ms |            371,499 |    30.08 |    49.87 |    52.48 |      52.55 |    52.56 |
|       50000 |  117.1 ms |            427,128 |    58.02 |    90.19 |    96.24 |      96.60 |    96.60 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.5 ms |            134,222 |     3.72 |     5.66 |     6.38 |       6.67 |     6.67 |
|        5000 |   27.5 ms |            182,098 |    12.46 |    21.57 |    22.24 |      22.28 |    22.29 |
|       10000 |   66.1 ms |            151,383 |    34.32 |    56.46 |    58.11 |      58.17 |    58.17 |
|       25000 |  183.8 ms |            136,033 |    92.91 |   155.07 |   171.91 |     172.14 |   172.17 |
|       50000 |  330.6 ms |            151,221 |   193.20 |   289.70 |   310.93 |     311.65 |   311.70 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.7 ms |             59,926 |     9.78 |    14.56 |    15.85 |      16.05 |    16.05 |
|        5000 |   66.1 ms |             75,681 |    36.94 |    57.53 |    61.99 |      62.89 |    62.98 |
|       10000 |  135.6 ms |             73,767 |    69.79 |   118.71 |   131.15 |     132.41 |   132.59 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 223.5 MB
  • Settled Cooldown RSS   : 87.5 MB (Clean GC release)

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
| Yatta     |      69,239 |     1.00x |    13% | 1.50ms | 2.97ms | 3.36ms |
| Raw Bun   |      55,921 |     0.81x |     6% | 1.59ms | 3.46ms | 3.55ms |
| Hono      |      68,260 |     0.99x |    12% | 1.30ms | 2.09ms | 2.88ms |
| Elysia    |      63,685 |     0.92x |    30% | 1.38ms | 3.18ms | 3.39ms |
| Express   |      37,919 |     0.55x |     4% | 2.57ms | 4.63ms | 6.32ms |
| Fastify   |      47,848 |     0.69x |     2% | 2.05ms | 3.46ms | 5.46ms |
| Koa       |      38,901 |     0.56x |    20% | 2.72ms | 4.08ms | 5.66ms |

  Yatta dispatch adds about -3.4µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
