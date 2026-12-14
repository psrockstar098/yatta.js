# Yatta Benchmarks

> Last run: `2026-12-14T19:51:16Z` · commit [`154e516`](https://github.com/psrockstar098/yatta.js/commit/154e5164de5840ee600cc6a559ae78a713cc4cbd) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 84.0 ms
  • End-to-End Runtime Task Cost    : 0.0220 ms/op
  • Peak RSS Memory        : 226.7 MB
  • RSS Heap Memory             : 98.62 MB
  • Raw Worker IPC Round-Trip      : 0.0182 ms/op
  • Scheduler + Graph Overhead     : 0.0038 ms/op
  • Settled Cooldown RSS   : 94.9 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.59 MB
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
| Yatta     |      65,629 |     1.00x |    16% | 1.42ms | 3.14ms | 3.26ms |
| Raw Bun   |      63,649 |     0.97x |    28% | 1.41ms | 3.14ms | 3.30ms |
| Hono      |      62,540 |     0.95x |     9% | 1.62ms | 3.15ms | 3.49ms |
| Elysia    |      59,421 |     0.91x |    20% | 1.44ms | 3.07ms | 3.26ms |
| Express   |      32,696 |     0.50x |    31% | 2.92ms | 4.89ms | 6.17ms |
| Fastify   |      45,651 |     0.70x |    10% | 1.97ms | 3.36ms | 4.32ms |
| Koa       |      38,335 |     0.58x |     7% | 2.38ms | 4.30ms | 5.82ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,682 |       0.28 |       0.30 |       0.30 |       0.30 |
|         100 |     0.7 ms |              146,691 |       0.26 |       0.41 |       0.42 |       0.42 |
|         500 |     1.4 ms |              347,430 |       0.79 |       1.18 |       1.22 |       1.23 |
|        1000 |     2.2 ms |              455,345 |       1.14 |       1.74 |       1.81 |       1.84 |
|        5000 |    17.4 ms |              286,790 |       9.08 |      12.96 |      12.97 |      12.97 |
|       10000 |    29.5 ms |              339,273 |      14.82 |      23.75 |      23.84 |      23.86 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.4 ms |            183,509 |     2.49 |     3.46 |     4.06 |       4.12 |     4.12 |
|        5000 |   17.7 ms |            283,136 |     8.66 |    12.85 |    13.22 |      13.24 |    13.24 |
|       10000 |   35.3 ms |            283,159 |    20.46 |    27.41 |    29.74 |      29.85 |    29.86 |
|       25000 |   86.9 ms |            287,563 |    43.54 |    70.14 |    72.92 |      73.35 |    73.38 |
|       50000 |  151.3 ms |            330,377 |    78.23 |   121.94 |   131.50 |     131.66 |   131.67 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.8 ms |            128,512 |     3.75 |     5.58 |     6.64 |       6.94 |     6.94 |
|        5000 |   33.7 ms |            148,166 |    16.57 |    27.22 |    27.96 |      27.99 |    27.99 |
|       10000 |   65.7 ms |            152,277 |    33.85 |    54.39 |    56.95 |      57.04 |    57.05 |
|       25000 |  166.3 ms |            150,289 |    89.97 |   145.67 |   154.74 |     155.10 |   155.12 |
|       50000 |  380.8 ms |            131,309 |   204.24 |   329.91 |   354.93 |     355.40 |   355.42 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   15.7 ms |             63,812 |     7.77 |    12.33 |    14.92 |      15.06 |    15.06 |
|        5000 |   66.9 ms |             74,780 |    38.09 |    59.12 |    63.67 |      64.63 |    64.72 |
|       10000 |  142.0 ms |             70,422 |    66.54 |   114.94 |   135.18 |     137.85 |   138.11 |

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
  • Raw Worker IPC Round-Trip      : 0.0182 ms/op
  • End-to-End Runtime Task Cost    : 0.0220 ms/op
  • Scheduler + Graph Overhead     : 0.0038 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,682 |       0.28 |       0.30 |       0.30 |       0.30 |
|         100 |     0.7 ms |              146,691 |       0.26 |       0.41 |       0.42 |       0.42 |
|         500 |     1.4 ms |              347,430 |       0.79 |       1.18 |       1.22 |       1.23 |
|        1000 |     2.2 ms |              455,345 |       1.14 |       1.74 |       1.81 |       1.84 |
|        5000 |    17.4 ms |              286,790 |       9.08 |      12.96 |      12.97 |      12.97 |
|       10000 |    29.5 ms |              339,273 |      14.82 |      23.75 |      23.84 |      23.86 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 98.62 MB
  • V8/JSC Heap Used             : 13.59 MB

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
| 1 CPU + 1 IO  |       2 |   31.4 ms |            318,666 |    14.81 |    23.14 |    24.21 |    24.29 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   40.7 ms |            245,525 |    22.90 |    32.70 |    33.37 |    33.37 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   25.4 ms |            392,989 |    12.43 |    19.40 |    20.11 |    20.21 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   29.2 ms |            342,480 |    14.27 |    22.59 |    22.86 |    22.89 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 84.0 ms
  • Peak Throughput Rate       : 297,511 ops/sec
  • Latency Distribution       : p50: 42.17ms | p90: 71.17ms | p99: 71.68ms | p99.9: 71.70ms | Max: 71.73ms
  • Memory (RSS)               : Baseline: 107.2 MB | Peak: 136.3 MB | Cooldown: 105.4 MB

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
|        1000 |    5.4 ms |            183,509 |     2.49 |     3.46 |     4.06 |       4.12 |     4.12 |
|        5000 |   17.7 ms |            283,136 |     8.66 |    12.85 |    13.22 |      13.24 |    13.24 |
|       10000 |   35.3 ms |            283,159 |    20.46 |    27.41 |    29.74 |      29.85 |    29.86 |
|       25000 |   86.9 ms |            287,563 |    43.54 |    70.14 |    72.92 |      73.35 |    73.38 |
|       50000 |  151.3 ms |            330,377 |    78.23 |   121.94 |   131.50 |     131.66 |   131.67 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.8 ms |            128,512 |     3.75 |     5.58 |     6.64 |       6.94 |     6.94 |
|        5000 |   33.7 ms |            148,166 |    16.57 |    27.22 |    27.96 |      27.99 |    27.99 |
|       10000 |   65.7 ms |            152,277 |    33.85 |    54.39 |    56.95 |      57.04 |    57.05 |
|       25000 |  166.3 ms |            150,289 |    89.97 |   145.67 |   154.74 |     155.10 |   155.12 |
|       50000 |  380.8 ms |            131,309 |   204.24 |   329.91 |   354.93 |     355.40 |   355.42 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   15.7 ms |             63,812 |     7.77 |    12.33 |    14.92 |      15.06 |    15.06 |
|        5000 |   66.9 ms |             74,780 |    38.09 |    59.12 |    63.67 |      64.63 |    64.72 |
|       10000 |  142.0 ms |             70,422 |    66.54 |   114.94 |   135.18 |     137.85 |   138.11 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 226.7 MB
  • Settled Cooldown RSS   : 94.9 MB (Clean GC release)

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
| Yatta     |      65,629 |     1.00x |    16% | 1.42ms | 3.14ms | 3.26ms |
| Raw Bun   |      63,649 |     0.97x |    28% | 1.41ms | 3.14ms | 3.30ms |
| Hono      |      62,540 |     0.95x |     9% | 1.62ms | 3.15ms | 3.49ms |
| Elysia    |      59,421 |     0.91x |    20% | 1.44ms | 3.07ms | 3.26ms |
| Express   |      32,696 |     0.50x |    31% | 2.92ms | 4.89ms | 6.17ms |
| Fastify   |      45,651 |     0.70x |    10% | 1.97ms | 3.36ms | 4.32ms |
| Koa       |      38,335 |     0.58x |     7% | 2.38ms | 4.30ms | 5.82ms |

  Yatta dispatch adds about -0.5µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: Yatta's own spread is 16%, so differences smaller
  than that are not resolved by this benchmark. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
