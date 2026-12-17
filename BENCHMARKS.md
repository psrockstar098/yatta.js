# Yatta Benchmarks

> Last run: `2026-12-17T13:00:37Z` · commit [`5f60ad4`](https://github.com/psrockstar098/yatta.js/commit/5f60ad4529ba64d5563752ee22881a8412bc6537) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 68.9 ms
  • End-to-End Runtime Task Cost    : 0.0196 ms/op
  • Peak RSS Memory        : 237.2 MB
  • RSS Heap Memory             : 89.18 MB
  • Raw Worker IPC Round-Trip      : 0.0135 ms/op
  • Scheduler + Graph Overhead     : 0.0061 ms/op
  • Settled Cooldown RSS   : 87.2 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.36 MB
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
| Yatta     |      95,453 |     1.00x |    17% | 1.06ms | 2.07ms | 2.82ms |
| Raw Bun   |     113,461 |     1.19x |    20% | 0.94ms | 1.91ms | 2.06ms |
| Hono      |      98,803 |     1.04x |    15% | 1.02ms | 1.91ms | 2.54ms |
| Elysia    |     116,767 |     1.22x |     3% | 0.95ms | 1.34ms | 1.84ms |
| Express   |      41,972 |     0.44x |     7% | 2.26ms | 4.53ms | 5.55ms |
| Fastify   |      55,383 |     0.58x |     6% | 1.71ms | 3.47ms | 4.62ms |
| Koa       |      46,527 |     0.49x |     8% | 1.95ms | 4.12ms | 5.37ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               21,231 |       0.22 |       0.24 |       0.24 |       0.24 |
|         100 |     0.9 ms |              115,893 |       0.19 |       0.61 |       0.61 |       0.61 |
|         500 |     1.3 ms |              397,921 |       0.62 |       0.92 |       0.95 |       0.96 |
|        1000 |     2.5 ms |              392,586 |       1.30 |       1.92 |       1.99 |       2.00 |
|        5000 |    14.6 ms |              341,944 |       7.87 |       9.97 |       9.97 |       9.97 |
|       10000 |    27.2 ms |              367,655 |      14.31 |      20.12 |      20.57 |      20.62 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.6 ms |            178,630 |     2.89 |     3.79 |     4.57 |       4.66 |     4.66 |
|        5000 |   19.0 ms |            263,379 |     9.05 |    12.72 |    13.19 |      13.24 |    13.24 |
|       10000 |   30.6 ms |            326,285 |    16.43 |    22.62 |    23.70 |      24.08 |    24.09 |
|       25000 |   66.2 ms |            377,804 |    34.89 |    47.97 |    51.57 |      52.03 |    52.05 |
|       50000 |  102.4 ms |            488,127 |    53.29 |    75.58 |    79.37 |      79.78 |    79.78 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.0 ms |            124,437 |     3.98 |     5.63 |     6.32 |       6.57 |     6.57 |
|        5000 |   29.4 ms |            170,118 |    14.42 |    23.45 |    24.14 |      24.18 |    24.19 |
|       10000 |   60.6 ms |            165,143 |    33.05 |    51.87 |    54.17 |      54.22 |    54.22 |
|       25000 |  168.2 ms |            148,654 |    90.88 |   147.10 |   154.66 |     155.08 |   155.12 |
|       50000 |  337.4 ms |            148,198 |   184.07 |   286.54 |   308.68 |     309.51 |   309.59 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   11.7 ms |             85,310 |     6.50 |     9.97 |    10.80 |      10.94 |    10.94 |
|        5000 |   46.6 ms |            107,315 |    23.63 |    40.35 |    44.04 |      44.68 |    44.74 |
|       10000 |   97.3 ms |            102,762 |    46.84 |    78.98 |    90.16 |      91.25 |    91.38 |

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
  • Raw Worker IPC Round-Trip      : 0.0135 ms/op
  • End-to-End Runtime Task Cost    : 0.0196 ms/op
  • Scheduler + Graph Overhead     : 0.0061 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               21,231 |       0.22 |       0.24 |       0.24 |       0.24 |
|         100 |     0.9 ms |              115,893 |       0.19 |       0.61 |       0.61 |       0.61 |
|         500 |     1.3 ms |              397,921 |       0.62 |       0.92 |       0.95 |       0.96 |
|        1000 |     2.5 ms |              392,586 |       1.30 |       1.92 |       1.99 |       2.00 |
|        5000 |    14.6 ms |              341,944 |       7.87 |       9.97 |       9.97 |       9.97 |
|       10000 |    27.2 ms |              367,655 |      14.31 |      20.12 |      20.57 |      20.62 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 89.18 MB
  • V8/JSC Heap Used             : 13.36 MB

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
| 1 CPU + 1 IO  |       2 |   33.4 ms |            299,388 |    16.83 |    24.81 |    25.87 |    25.93 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   28.1 ms |            355,346 |    14.22 |    20.15 |    20.23 |    20.24 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   22.7 ms |            440,599 |    11.76 |    18.19 |    18.95 |    19.19 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   23.4 ms |            428,010 |    12.88 |    17.43 |    18.03 |    18.07 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 68.9 ms
  • Peak Throughput Rate       : 362,966 ops/sec
  • Latency Distribution       : p50: 33.16ms | p90: 52.99ms | p99: 54.58ms | p99.9: 55.03ms | Max: 55.07ms
  • Memory (RSS)               : Baseline: 115.9 MB | Peak: 132.5 MB | Cooldown: 100.3 MB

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
|        1000 |    5.6 ms |            178,630 |     2.89 |     3.79 |     4.57 |       4.66 |     4.66 |
|        5000 |   19.0 ms |            263,379 |     9.05 |    12.72 |    13.19 |      13.24 |    13.24 |
|       10000 |   30.6 ms |            326,285 |    16.43 |    22.62 |    23.70 |      24.08 |    24.09 |
|       25000 |   66.2 ms |            377,804 |    34.89 |    47.97 |    51.57 |      52.03 |    52.05 |
|       50000 |  102.4 ms |            488,127 |    53.29 |    75.58 |    79.37 |      79.78 |    79.78 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.0 ms |            124,437 |     3.98 |     5.63 |     6.32 |       6.57 |     6.57 |
|        5000 |   29.4 ms |            170,118 |    14.42 |    23.45 |    24.14 |      24.18 |    24.19 |
|       10000 |   60.6 ms |            165,143 |    33.05 |    51.87 |    54.17 |      54.22 |    54.22 |
|       25000 |  168.2 ms |            148,654 |    90.88 |   147.10 |   154.66 |     155.08 |   155.12 |
|       50000 |  337.4 ms |            148,198 |   184.07 |   286.54 |   308.68 |     309.51 |   309.59 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   11.7 ms |             85,310 |     6.50 |     9.97 |    10.80 |      10.94 |    10.94 |
|        5000 |   46.6 ms |            107,315 |    23.63 |    40.35 |    44.04 |      44.68 |    44.74 |
|       10000 |   97.3 ms |            102,762 |    46.84 |    78.98 |    90.16 |      91.25 |    91.38 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 237.2 MB
  • Settled Cooldown RSS   : 87.2 MB (Clean GC release)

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
| Yatta     |      95,453 |     1.00x |    17% | 1.06ms | 2.07ms | 2.82ms |
| Raw Bun   |     113,461 |     1.19x |    20% | 0.94ms | 1.91ms | 2.06ms |
| Hono      |      98,803 |     1.04x |    15% | 1.02ms | 1.91ms | 2.54ms |
| Elysia    |     116,767 |     1.22x |     3% | 0.95ms | 1.34ms | 1.84ms |
| Express   |      41,972 |     0.44x |     7% | 2.26ms | 4.53ms | 5.55ms |
| Fastify   |      55,383 |     0.58x |     6% | 1.71ms | 3.47ms | 4.62ms |
| Koa       |      46,527 |     0.49x |     8% | 1.95ms | 4.12ms | 5.37ms |

  Yatta dispatch adds about 1.7µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: Yatta's own spread is 17%, so differences smaller
  than that are not resolved by this benchmark. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
