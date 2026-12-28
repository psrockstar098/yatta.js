# Yatta Benchmarks

> Last run: `2026-12-28T20:40:35Z` · commit [`05bfbe5`](https://github.com/psrockstar098/yatta.js/commit/05bfbe5a1763abc289cc425edb84853d096632e9) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 58.4 ms
  • End-to-End Runtime Task Cost    : 0.0222 ms/op
  • Peak RSS Memory        : 174.1 MB
  • RSS Heap Memory             : 64.95 MB
  • Raw Worker IPC Round-Trip      : 0.0213 ms/op
  • Scheduler + Graph Overhead     : 0.0009 ms/op
  • Settled Cooldown RSS   : 58.6 MB (Clean GC release)
  • V8/JSC Heap Used             : 8.92 MB
  • Worker Fleet Event Loop Lag : 10.17 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      86,573 |     1.00x |    24% | 1.22ms | 1.73ms | 2.26ms |
| Raw Bun   |      68,880 |     0.80x |    27% | 1.32ms | 2.82ms | 2.99ms |
| Hono      |      87,516 |     1.01x |     5% | 1.22ms | 1.64ms | 2.17ms |
| Elysia    |      82,653 |     0.95x |     8% | 1.13ms | 2.64ms | 2.78ms |
| Express   |      51,966 |     0.60x |    17% | 1.96ms | 2.97ms | 3.65ms |
| Fastify   |      67,593 |     0.78x |     5% | 1.52ms | 2.40ms | 3.10ms |
| Koa       |      55,682 |     0.64x |     5% | 1.81ms | 2.80ms | 3.48ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.9 ms |               11,260 |       0.41 |       0.42 |       0.42 |       0.42 |
|         100 |     0.4 ms |              246,989 |       0.17 |       0.24 |       0.28 |       0.28 |
|         500 |     1.8 ms |              272,483 |       0.74 |       1.10 |       1.12 |       1.14 |
|        1000 |     2.1 ms |              479,489 |       1.17 |       1.79 |       1.85 |       1.87 |
|        5000 |    15.9 ms |              313,770 |       9.32 |      12.31 |      12.34 |      12.36 |
|       10000 |    27.8 ms |              359,608 |      13.75 |      22.42 |      22.73 |      22.77 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.0 ms |            199,408 |     2.28 |     3.45 |     3.85 |       3.94 |     3.94 |
|        5000 |   15.3 ms |            326,729 |     8.09 |     9.68 |    10.00 |      10.03 |    10.04 |
|       10000 |   23.1 ms |            432,538 |     9.92 |    16.14 |    17.44 |      17.59 |    17.60 |
|       25000 |   46.7 ms |            535,169 |    25.55 |    33.03 |    34.49 |      34.50 |    34.50 |
|       50000 |   81.7 ms |            611,673 |    40.73 |    55.86 |    58.82 |      59.01 |    59.02 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.5 ms |            283,141 |     1.75 |     2.45 |     2.76 |       2.80 |     2.80 |
|        5000 |   16.6 ms |            300,580 |     9.66 |    12.36 |    12.72 |      12.73 |    12.73 |
|       10000 |   30.1 ms |            332,186 |    16.15 |    26.07 |    26.74 |      26.76 |    26.76 |
|       25000 |   81.4 ms |            307,205 |    45.36 |    65.92 |    68.94 |      69.00 |    69.00 |
|       50000 |  135.6 ms |            368,793 |    67.86 |   103.42 |   111.59 |     111.89 |   111.91 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.8 ms |             59,381 |     8.69 |    14.73 |    15.79 |      16.04 |    16.04 |
|        5000 |   56.6 ms |             88,353 |    28.62 |    50.70 |    54.77 |      55.17 |    55.22 |
|       10000 |  181.6 ms |             55,075 |   120.85 |   166.42 |   177.59 |     178.74 |   179.03 |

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
[1] Layer Overhead Decomposition (Micro-benchmarking 2,000 calls each):
  • Raw Worker IPC Round-Trip      : 0.0213 ms/op
  • End-to-End Runtime Task Cost    : 0.0222 ms/op
  • Scheduler + Graph Overhead     : 0.0009 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.9 ms |               11,260 |       0.41 |       0.42 |       0.42 |       0.42 |
|         100 |     0.4 ms |              246,989 |       0.17 |       0.24 |       0.28 |       0.28 |
|         500 |     1.8 ms |              272,483 |       0.74 |       1.10 |       1.12 |       1.14 |
|        1000 |     2.1 ms |              479,489 |       1.17 |       1.79 |       1.85 |       1.87 |
|        5000 |    15.9 ms |              313,770 |       9.32 |      12.31 |      12.34 |      12.36 |
|       10000 |    27.8 ms |              359,608 |      13.75 |      22.42 |      22.73 |      22.77 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.17 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 64.95 MB
  • V8/JSC Heap Used             : 8.92 MB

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
| 1 CPU + 1 IO  |       2 |   34.3 ms |            291,755 |    19.65 |    26.56 |    27.03 |    27.04 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   28.8 ms |            347,368 |    16.36 |    18.95 |    18.98 |    20.19 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   22.5 ms |            443,917 |    11.86 |    16.11 |    16.71 |    16.87 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   19.3 ms |            516,955 |     9.69 |    14.56 |    14.58 |    14.59 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 58.4 ms
  • Peak Throughput Rate       : 428,119 ops/sec
  • Latency Distribution       : p50: 30.14ms | p90: 44.71ms | p99: 46.83ms | p99.9: 47.13ms | Max: 47.14ms
  • Memory (RSS)               : Baseline: 96.9 MB | Peak: 109.3 MB | Cooldown: 82.3 MB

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
📊 [WORKLOAD 1] Zero-Delay FastPing (IPC & Scheduler Baseline):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.0 ms |            199,408 |     2.28 |     3.45 |     3.85 |       3.94 |     3.94 |
|        5000 |   15.3 ms |            326,729 |     8.09 |     9.68 |    10.00 |      10.03 |    10.04 |
|       10000 |   23.1 ms |            432,538 |     9.92 |    16.14 |    17.44 |      17.59 |    17.60 |
|       25000 |   46.7 ms |            535,169 |    25.55 |    33.03 |    34.49 |      34.50 |    34.50 |
|       50000 |   81.7 ms |            611,673 |    40.73 |    55.86 |    58.82 |      59.01 |    59.02 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.5 ms |            283,141 |     1.75 |     2.45 |     2.76 |       2.80 |     2.80 |
|        5000 |   16.6 ms |            300,580 |     9.66 |    12.36 |    12.72 |      12.73 |    12.73 |
|       10000 |   30.1 ms |            332,186 |    16.15 |    26.07 |    26.74 |      26.76 |    26.76 |
|       25000 |   81.4 ms |            307,205 |    45.36 |    65.92 |    68.94 |      69.00 |    69.00 |
|       50000 |  135.6 ms |            368,793 |    67.86 |   103.42 |   111.59 |     111.89 |   111.91 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.8 ms |             59,381 |     8.69 |    14.73 |    15.79 |      16.04 |    16.04 |
|        5000 |   56.6 ms |             88,353 |    28.62 |    50.70 |    54.77 |      55.17 |    55.22 |
|       10000 |  181.6 ms |             55,075 |   120.85 |   166.42 |   177.59 |     178.74 |   179.03 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 174.1 MB
  • Settled Cooldown RSS   : 58.6 MB (Clean GC release)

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
| Yatta     |      86,573 |     1.00x |    24% | 1.22ms | 1.73ms | 2.26ms |
| Raw Bun   |      68,880 |     0.80x |    27% | 1.32ms | 2.82ms | 2.99ms |
| Hono      |      87,516 |     1.01x |     5% | 1.22ms | 1.64ms | 2.17ms |
| Elysia    |      82,653 |     0.95x |     8% | 1.13ms | 2.64ms | 2.78ms |
| Express   |      51,966 |     0.60x |    17% | 1.96ms | 2.97ms | 3.65ms |
| Fastify   |      67,593 |     0.78x |     5% | 1.52ms | 2.40ms | 3.10ms |
| Koa       |      55,682 |     0.64x |     5% | 1.81ms | 2.80ms | 3.48ms |

  Yatta vs Raw Bun gap (20%) is inside run-to-run spread (Yatta 24%, Raw 27%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 27%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
