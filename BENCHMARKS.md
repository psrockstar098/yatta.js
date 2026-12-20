# Yatta Benchmarks

> Last run: `2026-12-20T02:06:49Z` · commit [`b0d5be8`](https://github.com/psrockstar098/yatta.js/commit/b0d5be8c84c59b335af68c60564aa090b5273ce9) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 51.9 ms
  • End-to-End Runtime Task Cost    : 0.0198 ms/op
  • Peak RSS Memory        : 153.5 MB
  • RSS Heap Memory             : 69.47 MB
  • Raw Worker IPC Round-Trip      : 0.0167 ms/op
  • Scheduler + Graph Overhead     : 0.0031 ms/op
  • Settled Cooldown RSS   : 115.4 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.58 MB
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      87,038 |     1.00x |    18% | 1.18ms | 1.71ms | 2.69ms |
| Raw Bun   |      67,383 |     0.77x |    22% | 1.31ms | 2.67ms | 2.78ms |
| Hono      |      85,414 |     0.98x |    14% | 1.13ms | 1.95ms | 3.86ms |
| Elysia    |      79,184 |     0.91x |    13% | 1.08ms | 2.67ms | 3.16ms |
| Express   |      60,573 |     0.70x |    15% | 1.60ms | 2.67ms | 3.75ms |
| Fastify   |      75,470 |     0.87x |     4% | 1.35ms | 2.10ms | 2.48ms |
| Koa       |      65,833 |     0.76x |     7% | 1.50ms | 2.32ms | 2.93ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               16,259 |       0.29 |       0.30 |       0.30 |       0.30 |
|         100 |     0.7 ms |              140,806 |       0.11 |       0.44 |       0.46 |       0.46 |
|         500 |     1.1 ms |              471,026 |       0.47 |       0.55 |       0.57 |       0.58 |
|        1000 |     1.7 ms |              595,604 |       0.74 |       1.25 |       1.27 |       1.27 |
|        5000 |    11.6 ms |              431,416 |       6.36 |       7.44 |       7.68 |       7.72 |
|       10000 |    20.1 ms |              498,101 |       9.36 |      14.72 |      14.85 |      14.91 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.2 ms |            161,857 |     2.67 |     3.39 |     4.59 |       4.68 |     4.68 |
|        5000 |   15.2 ms |            328,508 |     7.58 |     8.45 |     9.97 |      10.09 |    10.10 |
|       10000 |   22.7 ms |            440,086 |    11.03 |    13.74 |    15.16 |      16.20 |    16.22 |
|       25000 |   51.9 ms |            481,698 |    25.39 |    38.34 |    40.29 |      40.33 |    40.33 |
|       50000 |  100.1 ms |            499,251 |    52.91 |    76.70 |    81.44 |      81.59 |    81.59 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.4 ms |            184,852 |     2.14 |     2.76 |     3.14 |       3.42 |     3.42 |
|        5000 |   14.5 ms |            345,783 |     6.47 |     9.93 |    10.27 |      10.27 |    10.27 |
|       10000 |   28.6 ms |            350,073 |    13.99 |    23.37 |    23.96 |      24.00 |    24.00 |
|       25000 |   80.4 ms |            310,857 |    40.68 |    66.29 |    69.34 |      69.39 |    69.40 |
|       50000 |  151.6 ms |            329,922 |    78.64 |   120.69 |   129.46 |     129.63 |   129.65 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   14.4 ms |             69,396 |     7.64 |    12.49 |    13.68 |      13.85 |    13.85 |
|        5000 |   64.9 ms |             77,001 |    30.99 |    55.11 |    62.75 |      63.74 |    63.82 |
|       10000 |  122.3 ms |             81,762 |    58.60 |   104.04 |   117.19 |     119.16 |   119.34 |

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
  • Raw Worker IPC Round-Trip      : 0.0167 ms/op
  • End-to-End Runtime Task Cost    : 0.0198 ms/op
  • Scheduler + Graph Overhead     : 0.0031 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               16,259 |       0.29 |       0.30 |       0.30 |       0.30 |
|         100 |     0.7 ms |              140,806 |       0.11 |       0.44 |       0.46 |       0.46 |
|         500 |     1.1 ms |              471,026 |       0.47 |       0.55 |       0.57 |       0.58 |
|        1000 |     1.7 ms |              595,604 |       0.74 |       1.25 |       1.27 |       1.27 |
|        5000 |    11.6 ms |              431,416 |       6.36 |       7.44 |       7.68 |       7.72 |
|       10000 |    20.1 ms |              498,101 |       9.36 |      14.72 |      14.85 |      14.91 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.47 MB
  • V8/JSC Heap Used             : 13.58 MB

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
| 1 CPU + 1 IO  |       2 |   30.9 ms |            323,567 |    15.70 |    20.12 |    20.65 |    20.78 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   24.1 ms |            414,539 |    12.42 |    18.10 |    18.25 |    18.25 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   16.9 ms |            590,002 |     8.67 |    11.62 |    11.75 |    11.94 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   18.6 ms |            538,246 |     8.58 |    12.88 |    13.06 |    13.07 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 51.9 ms
  • Peak Throughput Rate       : 482,076 ops/sec
  • Latency Distribution       : p50: 26.37ms | p90: 40.35ms | p99: 40.99ms | p99.9: 41.02ms | Max: 41.03ms
  • Memory (RSS)               : Baseline: 96.7 MB | Peak: 108.4 MB | Cooldown: 81.9 MB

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
|        1000 |    6.2 ms |            161,857 |     2.67 |     3.39 |     4.59 |       4.68 |     4.68 |
|        5000 |   15.2 ms |            328,508 |     7.58 |     8.45 |     9.97 |      10.09 |    10.10 |
|       10000 |   22.7 ms |            440,086 |    11.03 |    13.74 |    15.16 |      16.20 |    16.22 |
|       25000 |   51.9 ms |            481,698 |    25.39 |    38.34 |    40.29 |      40.33 |    40.33 |
|       50000 |  100.1 ms |            499,251 |    52.91 |    76.70 |    81.44 |      81.59 |    81.59 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.4 ms |            184,852 |     2.14 |     2.76 |     3.14 |       3.42 |     3.42 |
|        5000 |   14.5 ms |            345,783 |     6.47 |     9.93 |    10.27 |      10.27 |    10.27 |
|       10000 |   28.6 ms |            350,073 |    13.99 |    23.37 |    23.96 |      24.00 |    24.00 |
|       25000 |   80.4 ms |            310,857 |    40.68 |    66.29 |    69.34 |      69.39 |    69.40 |
|       50000 |  151.6 ms |            329,922 |    78.64 |   120.69 |   129.46 |     129.63 |   129.65 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   14.4 ms |             69,396 |     7.64 |    12.49 |    13.68 |      13.85 |    13.85 |
|        5000 |   64.9 ms |             77,001 |    30.99 |    55.11 |    62.75 |      63.74 |    63.82 |
|       10000 |  122.3 ms |             81,762 |    58.60 |   104.04 |   117.19 |     119.16 |   119.34 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 153.5 MB
  • Settled Cooldown RSS   : 115.4 MB (Clean GC release)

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
| Yatta     |      87,038 |     1.00x |    18% | 1.18ms | 1.71ms | 2.69ms |
| Raw Bun   |      67,383 |     0.77x |    22% | 1.31ms | 2.67ms | 2.78ms |
| Hono      |      85,414 |     0.98x |    14% | 1.13ms | 1.95ms | 3.86ms |
| Elysia    |      79,184 |     0.91x |    13% | 1.08ms | 2.67ms | 3.16ms |
| Express   |      60,573 |     0.70x |    15% | 1.60ms | 2.67ms | 3.75ms |
| Fastify   |      75,470 |     0.87x |     4% | 1.35ms | 2.10ms | 2.48ms |
| Koa       |      65,833 |     0.76x |     7% | 1.50ms | 2.32ms | 2.93ms |

  Yatta dispatch adds about -3.4µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 22%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
