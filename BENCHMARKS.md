# Yatta Benchmarks

> Last run: `2026-12-29T13:59:48Z` · commit [`44423c6`](https://github.com/psrockstar098/yatta.js/commit/44423c65dd9f3f0669ed0e9e434cb1441ed8bf25) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 59.4 ms
  • End-to-End Runtime Task Cost    : 0.0238 ms/op
  • Peak RSS Memory        : 175.4 MB
  • RSS Heap Memory             : 65.40 MB
  • Raw Worker IPC Round-Trip      : 0.0205 ms/op
  • Scheduler + Graph Overhead     : 0.0033 ms/op
  • Settled Cooldown RSS   : 57.7 MB (Clean GC release)
  • V8/JSC Heap Used             : 7.69 MB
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
| Yatta     |      79,396 |     1.00x |     6% | 1.36ms | 1.91ms | 2.51ms |
| Raw Bun   |      67,032 |     0.84x |    14% | 1.36ms | 3.06ms | 3.34ms |
| Hono      |      78,909 |     0.99x |     4% | 1.38ms | 1.99ms | 2.21ms |
| Elysia    |      70,853 |     0.89x |    26% | 1.30ms | 3.01ms | 3.09ms |
| Express   |      45,102 |     0.57x |    19% | 2.18ms | 3.63ms | 4.56ms |
| Fastify   |      60,093 |     0.76x |    14% | 1.72ms | 2.72ms | 3.28ms |
| Koa       |      48,512 |     0.61x |    15% | 2.13ms | 3.44ms | 4.03ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               15,499 |       0.28 |       0.29 |       0.29 |       0.29 |
|         100 |     0.5 ms |              195,278 |       0.23 |       0.30 |       0.33 |       0.33 |
|         500 |     1.7 ms |              298,887 |       0.89 |       1.43 |       1.49 |       1.51 |
|        1000 |     3.3 ms |              300,055 |       1.45 |       2.06 |       2.16 |       2.19 |
|        5000 |    15.3 ms |              326,645 |       9.23 |      10.61 |      10.74 |      10.75 |
|       10000 |    27.2 ms |              368,242 |      14.45 |      20.49 |      20.77 |      20.91 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.3 ms |            120,000 |     3.37 |     5.44 |     7.07 |       7.18 |     7.18 |
|        5000 |   15.0 ms |            333,576 |     8.10 |     8.82 |     9.06 |       9.11 |     9.11 |
|       10000 |   28.4 ms |            351,845 |    12.41 |    20.32 |    20.74 |      20.77 |    20.77 |
|       25000 |   61.1 ms |            408,873 |    30.36 |    41.84 |    45.16 |      45.19 |    45.19 |
|       50000 |  137.7 ms |            363,025 |    68.77 |   105.12 |   109.13 |     109.36 |   109.36 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.4 ms |            183,957 |     2.58 |     3.75 |     4.23 |       4.45 |     4.45 |
|        5000 |   17.8 ms |            281,483 |     8.47 |    13.01 |    13.47 |      13.48 |    13.48 |
|       10000 |   34.6 ms |            289,357 |    14.98 |    23.26 |    24.15 |      24.30 |    24.32 |
|       25000 |   95.4 ms |            261,952 |    48.67 |    79.92 |    84.69 |      84.91 |    84.92 |
|       50000 |  190.6 ms |            262,358 |    96.98 |   151.06 |   164.38 |     164.87 |   164.90 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   18.9 ms |             52,850 |    11.17 |    16.59 |    17.81 |      18.04 |    18.04 |
|        5000 |   68.3 ms |             73,208 |    34.39 |    60.00 |    65.91 |      66.67 |    66.75 |
|       10000 |  133.1 ms |             75,141 |    67.53 |   117.51 |   128.70 |     129.86 |   129.97 |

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
  • Raw Worker IPC Round-Trip      : 0.0205 ms/op
  • End-to-End Runtime Task Cost    : 0.0238 ms/op
  • Scheduler + Graph Overhead     : 0.0033 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               15,499 |       0.28 |       0.29 |       0.29 |       0.29 |
|         100 |     0.5 ms |              195,278 |       0.23 |       0.30 |       0.33 |       0.33 |
|         500 |     1.7 ms |              298,887 |       0.89 |       1.43 |       1.49 |       1.51 |
|        1000 |     3.3 ms |              300,055 |       1.45 |       2.06 |       2.16 |       2.19 |
|        5000 |    15.3 ms |              326,645 |       9.23 |      10.61 |      10.74 |      10.75 |
|       10000 |    27.2 ms |              368,242 |      14.45 |      20.49 |      20.77 |      20.91 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 65.40 MB
  • V8/JSC Heap Used             : 7.69 MB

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
| 1 CPU + 1 IO  |       2 |   43.1 ms |            232,029 |    21.94 |    29.92 |    30.81 |    30.94 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   28.1 ms |            356,451 |    15.29 |    19.61 |    19.89 |    20.02 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   27.8 ms |            360,351 |    12.61 |    21.41 |    21.68 |    21.80 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   22.3 ms |            448,989 |    10.33 |    16.54 |    16.72 |    16.72 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 59.4 ms
  • Peak Throughput Rate       : 421,143 ops/sec
  • Latency Distribution       : p50: 28.30ms | p90: 44.55ms | p99: 45.26ms | p99.9: 45.31ms | Max: 45.33ms
  • Memory (RSS)               : Baseline: 93.3 MB | Peak: 109.2 MB | Cooldown: 83.1 MB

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
|        1000 |    8.3 ms |            120,000 |     3.37 |     5.44 |     7.07 |       7.18 |     7.18 |
|        5000 |   15.0 ms |            333,576 |     8.10 |     8.82 |     9.06 |       9.11 |     9.11 |
|       10000 |   28.4 ms |            351,845 |    12.41 |    20.32 |    20.74 |      20.77 |    20.77 |
|       25000 |   61.1 ms |            408,873 |    30.36 |    41.84 |    45.16 |      45.19 |    45.19 |
|       50000 |  137.7 ms |            363,025 |    68.77 |   105.12 |   109.13 |     109.36 |   109.36 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.4 ms |            183,957 |     2.58 |     3.75 |     4.23 |       4.45 |     4.45 |
|        5000 |   17.8 ms |            281,483 |     8.47 |    13.01 |    13.47 |      13.48 |    13.48 |
|       10000 |   34.6 ms |            289,357 |    14.98 |    23.26 |    24.15 |      24.30 |    24.32 |
|       25000 |   95.4 ms |            261,952 |    48.67 |    79.92 |    84.69 |      84.91 |    84.92 |
|       50000 |  190.6 ms |            262,358 |    96.98 |   151.06 |   164.38 |     164.87 |   164.90 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   18.9 ms |             52,850 |    11.17 |    16.59 |    17.81 |      18.04 |    18.04 |
|        5000 |   68.3 ms |             73,208 |    34.39 |    60.00 |    65.91 |      66.67 |    66.75 |
|       10000 |  133.1 ms |             75,141 |    67.53 |   117.51 |   128.70 |     129.86 |   129.97 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 175.4 MB
  • Settled Cooldown RSS   : 57.7 MB (Clean GC release)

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
| Yatta     |      79,396 |     1.00x |     6% | 1.36ms | 1.91ms | 2.51ms |
| Raw Bun   |      67,032 |     0.84x |    14% | 1.36ms | 3.06ms | 3.34ms |
| Hono      |      78,909 |     0.99x |     4% | 1.38ms | 1.99ms | 2.21ms |
| Elysia    |      70,853 |     0.89x |    26% | 1.30ms | 3.01ms | 3.09ms |
| Express   |      45,102 |     0.57x |    19% | 2.18ms | 3.63ms | 4.56ms |
| Fastify   |      60,093 |     0.76x |    14% | 1.72ms | 2.72ms | 3.28ms |
| Koa       |      48,512 |     0.61x |    15% | 2.13ms | 3.44ms | 4.03ms |

  Yatta dispatch adds about -2.3µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 26%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
