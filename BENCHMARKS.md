# Yatta Benchmarks

> Last run: `2026-12-11T23:17:43Z` · commit [`64e405e`](https://github.com/psrockstar098/yatta.js/commit/64e405ef49279aab3a13e5bbf74dbde305e30969) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 98.2 ms
  • End-to-End Runtime Task Cost    : 0.0344 ms/op
  • Peak RSS Memory        : 219.4 MB
  • RSS Heap Memory             : 99.31 MB
  • Raw Worker IPC Round-Trip      : 0.0331 ms/op
  • Scheduler + Graph Overhead     : 0.0013 ms/op
  • Settled Cooldown RSS   : 158.6 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.91 MB
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)
```

## Framework comparison

Head-to-head HTTP throughput: one `GET /json` route per framework,
20,000 requests at 100 concurrent connections (keep-alive).
Each framework is measured in its own process, three times, and the median is
reported. `Spread` is how far apart a framework's own runs were — if two
frameworks are within each other's spread, the data does not separate them.

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      66,429 |     1.00x |    12% | 1.56ms | 2.58ms | 3.43ms |
| Raw Bun   |      73,123 |     1.10x |    20% | 1.28ms | 2.01ms | 2.46ms |
| Hono      |      57,860 |     0.87x |     5% | 1.51ms | 2.86ms | 4.13ms |
| Elysia    |      68,803 |     1.04x |     8% | 1.33ms | 2.39ms | 2.80ms |
| Express   |      21,323 |     0.32x |     6% | 4.16ms | 7.78ms | 9.27ms |
| Fastify   |      30,086 |     0.45x |     1% | 2.99ms | 6.39ms | 8.15ms |
| Koa       |      23,247 |     0.35x |     2% | 3.86ms | 7.32ms | 8.44ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,195 |       0.38 |       0.39 |       0.39 |       0.39 |
|         100 |     0.6 ms |              169,998 |       0.26 |       0.42 |       0.45 |       0.45 |
|         500 |     1.9 ms |              266,033 |       0.90 |       1.30 |       1.36 |       1.40 |
|        1000 |     3.4 ms |              298,003 |       1.62 |       2.24 |       2.25 |       2.27 |
|        5000 |    20.7 ms |              241,751 |      10.64 |      13.49 |      13.52 |      13.54 |
|       10000 |    43.8 ms |              228,273 |      21.85 |      33.52 |      33.91 |      34.01 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.1 ms |            109,861 |     4.61 |     6.24 |     7.39 |       7.48 |     7.48 |
|        5000 |   24.1 ms |            207,771 |    11.25 |    16.32 |    16.80 |      16.87 |    16.88 |
|       10000 |   49.1 ms |            203,698 |    25.49 |    38.68 |    40.53 |      40.61 |    40.62 |
|       25000 |  105.0 ms |            238,038 |    54.43 |    67.39 |    72.23 |      72.48 |    72.52 |
|       50000 |  169.8 ms |            294,475 |    88.13 |   121.32 |   125.54 |     126.25 |   126.42 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.6 ms |             79,442 |     6.35 |     9.48 |    10.82 |      11.09 |    11.09 |
|        5000 |   50.9 ms |             98,230 |    24.60 |    38.38 |    39.43 |      39.46 |    39.46 |
|       10000 |  110.4 ms |             90,567 |    53.77 |    89.66 |    92.81 |      92.85 |    92.86 |
|       25000 |  290.7 ms |             85,998 |   150.76 |   255.30 |   270.26 |     270.91 |   270.93 |
|       50000 |  532.1 ms |             93,961 |   286.44 |   455.24 |   482.90 |     484.84 |   485.87 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   21.6 ms |             46,216 |    11.84 |    18.85 |    20.48 |      20.69 |    20.69 |
|        5000 |   86.5 ms |             57,809 |    47.15 |    75.74 |    82.96 |      84.10 |    84.20 |
|       10000 |  160.7 ms |             62,224 |    80.61 |   137.09 |   154.21 |     156.57 |   156.85 |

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
  • Raw Worker IPC Round-Trip      : 0.0331 ms/op
  • End-to-End Runtime Task Cost    : 0.0344 ms/op
  • Scheduler + Graph Overhead     : 0.0013 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,195 |       0.38 |       0.39 |       0.39 |       0.39 |
|         100 |     0.6 ms |              169,998 |       0.26 |       0.42 |       0.45 |       0.45 |
|         500 |     1.9 ms |              266,033 |       0.90 |       1.30 |       1.36 |       1.40 |
|        1000 |     3.4 ms |              298,003 |       1.62 |       2.24 |       2.25 |       2.27 |
|        5000 |    20.7 ms |              241,751 |      10.64 |      13.49 |      13.52 |      13.54 |
|       10000 |    43.8 ms |              228,273 |      21.85 |      33.52 |      33.91 |      34.01 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 99.31 MB
  • V8/JSC Heap Used             : 13.91 MB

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
| 1 CPU + 1 IO  |       2 |   53.5 ms |            186,907 |    25.55 |    39.43 |    39.81 |    40.72 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   40.8 ms |            245,200 |    20.65 |    29.30 |    29.87 |    29.90 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   35.0 ms |            286,113 |    18.69 |    27.69 |    28.61 |    28.99 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   34.0 ms |            293,796 |    17.81 |    25.40 |    25.91 |    26.05 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 98.2 ms
  • Peak Throughput Rate       : 254,705 ops/sec
  • Latency Distribution       : p50: 44.56ms | p90: 74.57ms | p99: 76.97ms | p99.9: 77.34ms | Max: 77.39ms
  • Memory (RSS)               : Baseline: 110.6 MB | Peak: 132.2 MB | Cooldown: 105.5 MB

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
|        1000 |    9.1 ms |            109,861 |     4.61 |     6.24 |     7.39 |       7.48 |     7.48 |
|        5000 |   24.1 ms |            207,771 |    11.25 |    16.32 |    16.80 |      16.87 |    16.88 |
|       10000 |   49.1 ms |            203,698 |    25.49 |    38.68 |    40.53 |      40.61 |    40.62 |
|       25000 |  105.0 ms |            238,038 |    54.43 |    67.39 |    72.23 |      72.48 |    72.52 |
|       50000 |  169.8 ms |            294,475 |    88.13 |   121.32 |   125.54 |     126.25 |   126.42 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.6 ms |             79,442 |     6.35 |     9.48 |    10.82 |      11.09 |    11.09 |
|        5000 |   50.9 ms |             98,230 |    24.60 |    38.38 |    39.43 |      39.46 |    39.46 |
|       10000 |  110.4 ms |             90,567 |    53.77 |    89.66 |    92.81 |      92.85 |    92.86 |
|       25000 |  290.7 ms |             85,998 |   150.76 |   255.30 |   270.26 |     270.91 |   270.93 |
|       50000 |  532.1 ms |             93,961 |   286.44 |   455.24 |   482.90 |     484.84 |   485.87 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   21.6 ms |             46,216 |    11.84 |    18.85 |    20.48 |      20.69 |    20.69 |
|        5000 |   86.5 ms |             57,809 |    47.15 |    75.74 |    82.96 |      84.10 |    84.20 |
|       10000 |  160.7 ms |             62,224 |    80.61 |   137.09 |   154.21 |     156.57 |   156.85 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 219.4 MB
  • Settled Cooldown RSS   : 158.6 MB (Clean GC release)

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
| Yatta     |      66,429 |     1.00x |    12% | 1.56ms | 2.58ms | 3.43ms |
| Raw Bun   |      73,123 |     1.10x |    20% | 1.28ms | 2.01ms | 2.46ms |
| Hono      |      57,860 |     0.87x |     5% | 1.51ms | 2.86ms | 4.13ms |
| Elysia    |      68,803 |     1.04x |     8% | 1.33ms | 2.39ms | 2.80ms |
| Express   |      21,323 |     0.32x |     6% | 4.16ms | 7.78ms | 9.27ms |
| Fastify   |      30,086 |     0.45x |     1% | 2.99ms | 6.39ms | 8.15ms |
| Koa       |      23,247 |     0.35x |     2% | 3.86ms | 7.32ms | 8.44ms |

  Yatta dispatch adds about 1.4µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
