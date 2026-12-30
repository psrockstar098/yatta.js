# Yatta Benchmarks

> Last run: `2026-12-30T00:04:12Z` · commit [`475e8f3`](https://github.com/psrockstar098/yatta.js/commit/475e8f395a144542013d84c38f95885c0124d98f) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 65.3 ms
  • End-to-End Runtime Task Cost    : 0.0298 ms/op
  • Peak RSS Memory        : 81.2 MB
  • RSS Heap Memory             : 67.61 MB
  • Raw Worker IPC Round-Trip      : 0.0242 ms/op
  • Scheduler + Graph Overhead     : 0.0056 ms/op
  • Settled Cooldown RSS   : 66.5 MB (Clean GC release)
  • V8/JSC Heap Used             : 5.18 MB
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
| Yatta     |      36,626 |     1.00x |    12% | 2.65ms | 4.74ms | 5.27ms |
| Yatta Native |      52,868 |     1.44x |    13% | 1.89ms | 2.38ms | 3.12ms |
| Raw Bun   |      41,364 |     1.13x |    16% | 2.15ms | 4.79ms | 5.11ms |
| Hono      |      34,049 |     0.93x |     7% | 2.69ms | 4.75ms | 5.40ms |
| Elysia    |      44,137 |     1.21x |    23% | 1.98ms | 4.72ms | 5.12ms |
| Express   |      30,682 |     0.84x |    19% | 2.31ms | 5.58ms | 6.60ms |
| Fastify   |      51,148 |     1.40x |    17% | 1.72ms | 4.33ms | 5.28ms |
| Koa       |      33,403 |     0.91x |    15% | 2.18ms | 5.50ms | 6.52ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               16,076 |       0.60 |       0.62 |       0.62 |       0.62 |
|         100 |     0.9 ms |              109,495 |       0.61 |       0.64 |       0.91 |       0.91 |
|         500 |     1.8 ms |              272,664 |       1.26 |       1.75 |       1.83 |       1.83 |
|        1000 |     3.6 ms |              275,833 |       3.33 |       3.60 |       3.62 |       3.62 |
|        5000 |    19.0 ms |              263,309 |      14.24 |      18.38 |      18.78 |      18.99 |
|       10000 |    33.8 ms |              295,792 |      20.55 |      33.28 |      33.71 |      33.80 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.3 ms |            233,183 |     3.98 |     4.24 |     4.28 |       4.29 |     4.29 |
|        5000 |   20.2 ms |            247,246 |    14.88 |    19.94 |    20.20 |      20.22 |    20.22 |
|       10000 |   29.5 ms |            338,957 |    20.96 |    28.56 |    29.21 |      29.45 |    29.50 |
|       25000 |   61.6 ms |            405,880 |    39.74 |    57.66 |    61.35 |      61.57 |    61.59 |
|       50000 |  143.9 ms |            347,542 |    80.33 |   134.69 |   143.57 |     143.82 |   143.86 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.4 ms |            186,908 |     4.75 |     5.24 |     5.34 |       5.35 |     5.35 |
|        5000 |   20.8 ms |            240,564 |    15.53 |    20.09 |    20.74 |      20.78 |    20.78 |
|       10000 |   39.3 ms |            254,179 |    25.30 |    37.40 |    39.22 |      39.33 |    39.34 |
|       25000 |  101.0 ms |            247,473 |    57.15 |    95.61 |   100.71 |     100.99 |   101.02 |
|       50000 |  210.6 ms |            237,404 |   123.04 |   195.94 |   210.05 |     210.56 |   210.61 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   37.4 ms |             26,706 |    19.55 |    33.94 |    37.14 |      37.44 |    37.44 |
|        5000 |  163.4 ms |             30,599 |    77.04 |   145.86 |   161.74 |     163.27 |   163.40 |
|       10000 |  336.0 ms |             29,760 |   172.04 |   301.59 |   332.62 |     335.68 |   336.01 |

## Full logs

<details>
<summary>Worker runtime deep profile (full log)</summary>

```

=======================================================
   🚀 YATTA WORKER RUNTIME — DEEP PROFILE & STRESS TEST
=======================================================

[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 3 (smol: false)
  • Total OS Threads  : 4
[1] Layer Overhead Decomposition (Micro-benchmarking 2,000 calls each):
  • Raw Worker IPC Round-Trip      : 0.0242 ms/op
  • End-to-End Runtime Task Cost    : 0.0298 ms/op
  • Scheduler + Graph Overhead     : 0.0056 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               16,076 |       0.60 |       0.62 |       0.62 |       0.62 |
|         100 |     0.9 ms |              109,495 |       0.61 |       0.64 |       0.91 |       0.91 |
|         500 |     1.8 ms |              272,664 |       1.26 |       1.75 |       1.83 |       1.83 |
|        1000 |     3.6 ms |              275,833 |       3.33 |       3.60 |       3.62 |       3.62 |
|        5000 |    19.0 ms |              263,309 |      14.24 |      18.38 |      18.78 |      18.99 |
|       10000 |    33.8 ms |              295,792 |      20.55 |      33.28 |      33.71 |      33.80 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 67.61 MB
  • V8/JSC Heap Used             : 5.18 MB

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

[1] Hardware Topology Matrix Sweep (10,000 tasks, 4 cores, 1 discarded warmup round + 3 rotated rounds, true median):
| Configuration | Threads | Duration  | Throughput (ops/s) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) |
|:--------------|:-------:|:---------:|:------------------:|:--------:|:--------:|:--------:|:--------:|
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  warmup 1+1: 280,551 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  warmup 1+2: 387,439 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  warmup 2+1: 469,227 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  warmup 2+2: 460,957 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 1 1+2: 428,400 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 1 2+1: 350,039 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 1 2+2: 448,553 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 1 1+1: 517,073 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 2 2+1: 589,532 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 2 2+2: 468,731 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 2 1+1: 414,862 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 2 1+2: 438,239 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 3 2+2: 445,021 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 3 1+1: 555,872 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 3 1+2: 344,003 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 3 2+1: 558,804 ops/s
| 1 CPU + 1 IO  |       2 |   19.3 ms |            517,073 |    12.61 |    19.09 |    19.29 |    19.34 |
| 1 CPU + 2 IO  |       3 |   23.3 ms |            428,400 |    12.82 |    23.08 |    23.29 |    23.34 |
| 2 CPU + 1 IO  |       3 |   17.9 ms |            558,804 |    11.12 |    17.62 |    17.84 |    17.89 |
| 2 CPU + 2 IO  |       4 |   22.3 ms |            448,553 |    13.13 |    21.20 |    22.07 |    22.29 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 3 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 65.3 ms
  • Peak Throughput Rate       : 382,702 ops/sec
  • Latency Distribution       : p50: 38.45ms | p90: 63.81ms | p99: 65.18ms | p99.9: 65.30ms | Max: 65.31ms
  • Memory (RSS)               : Baseline: 73.4 MB | Peak: 101.1 MB | Cooldown: 83.1 MB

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
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 3 (smol: false)
  • Total OS Threads  : 4
📊 [WORKLOAD 1] Zero-Delay FastPing (IPC & Scheduler Baseline):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.3 ms |            233,183 |     3.98 |     4.24 |     4.28 |       4.29 |     4.29 |
|        5000 |   20.2 ms |            247,246 |    14.88 |    19.94 |    20.20 |      20.22 |    20.22 |
|       10000 |   29.5 ms |            338,957 |    20.96 |    28.56 |    29.21 |      29.45 |    29.50 |
|       25000 |   61.6 ms |            405,880 |    39.74 |    57.66 |    61.35 |      61.57 |    61.59 |
|       50000 |  143.9 ms |            347,542 |    80.33 |   134.69 |   143.57 |     143.82 |   143.86 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.4 ms |            186,908 |     4.75 |     5.24 |     5.34 |       5.35 |     5.35 |
|        5000 |   20.8 ms |            240,564 |    15.53 |    20.09 |    20.74 |      20.78 |    20.78 |
|       10000 |   39.3 ms |            254,179 |    25.30 |    37.40 |    39.22 |      39.33 |    39.34 |
|       25000 |  101.0 ms |            247,473 |    57.15 |    95.61 |   100.71 |     100.99 |   101.02 |
|       50000 |  210.6 ms |            237,404 |   123.04 |   195.94 |   210.05 |     210.56 |   210.61 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   37.4 ms |             26,706 |    19.55 |    33.94 |    37.14 |      37.44 |    37.44 |
|        5000 |  163.4 ms |             30,599 |    77.04 |   145.86 |   161.74 |     163.27 |   163.40 |
|       10000 |  336.0 ms |             29,760 |   172.04 |   301.59 |   332.62 |     335.68 |   336.01 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 81.2 MB
  • Settled Cooldown RSS   : 66.5 MB (Clean GC release)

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
Method: one process per framework + separate client process, 5 repetitions each, median reported.
All frameworks run under Bun; Express/Fastify/Koa via Bun's Node-compat HTTP server, not Node.
Bare single-route dispatch only — no auth/db/middleware. Two Yatta lanes only: Yatta (app API) and Yatta Native (merged best lane; plain dynamic handler here, same workload as the rest).

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      36,626 |     1.00x |    12% | 2.65ms | 4.74ms | 5.27ms |
| Yatta Native |      52,868 |     1.44x |    13% | 1.89ms | 2.38ms | 3.12ms |
| Raw Bun   |      41,364 |     1.13x |    16% | 2.15ms | 4.79ms | 5.11ms |
| Hono      |      34,049 |     0.93x |     7% | 2.69ms | 4.75ms | 5.40ms |
| Elysia    |      44,137 |     1.21x |    23% | 1.98ms | 4.72ms | 5.12ms |
| Express   |      30,682 |     0.84x |    19% | 2.31ms | 5.58ms | 6.60ms |
| Fastify   |      51,148 |     1.40x |    17% | 1.72ms | 4.33ms | 5.28ms |
| Koa       |      33,403 |     0.91x |    15% | 2.18ms | 5.50ms | 6.52ms |

  Yatta vs Raw Bun gap (13%) is inside run-to-run spread (Yatta 12%, Raw 16%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 23%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
