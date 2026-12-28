# Yatta Benchmarks

> Last run: `2026-12-28T18:53:26Z` · commit [`3b33abd`](https://github.com/psrockstar098/yatta.js/commit/3b33abd56574af1938186765665bb3755ed2b790) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 64.3 ms
  • End-to-End Runtime Task Cost    : 0.0223 ms/op
  • Peak RSS Memory        : 171.2 MB
  • RSS Heap Memory             : 69.77 MB
  • Raw Worker IPC Round-Trip      : 0.0177 ms/op
  • Scheduler + Graph Overhead     : 0.0046 ms/op
  • Settled Cooldown RSS   : 69.4 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.36 MB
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
| Yatta     |      80,638 |     1.00x |     4% | 1.36ms | 1.86ms | 2.16ms |
| Raw Bun   |      58,236 |     0.72x |    23% | 1.50ms | 3.06ms | 3.14ms |
| Hono      |      79,056 |     0.98x |    34% | 1.37ms | 1.91ms | 2.60ms |
| Elysia    |      67,139 |     0.83x |    11% | 1.65ms | 2.35ms | 3.89ms |
| Express   |      44,942 |     0.56x |    10% | 2.15ms | 3.67ms | 4.57ms |
| Fastify   |      61,914 |     0.77x |     4% | 1.69ms | 2.63ms | 3.32ms |
| Koa       |      49,234 |     0.61x |     9% | 2.01ms | 3.41ms | 4.23ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               18,616 |       0.25 |       0.26 |       0.26 |       0.26 |
|         100 |     0.4 ms |              279,728 |       0.15 |       0.28 |       0.31 |       0.31 |
|         500 |     1.3 ms |              384,785 |       0.65 |       1.03 |       1.09 |       1.11 |
|        1000 |     2.3 ms |              431,142 |       1.18 |       1.87 |       2.04 |       2.07 |
|        5000 |    15.0 ms |              333,067 |       9.07 |      10.59 |      11.03 |      11.05 |
|       10000 |    23.4 ms |              427,891 |      11.63 |      16.72 |      17.37 |      17.58 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.8 ms |            147,501 |     3.77 |     4.94 |     5.76 |       5.85 |     5.85 |
|        5000 |   18.3 ms |            273,629 |     9.92 |    12.28 |    12.49 |      12.52 |    12.52 |
|       10000 |   25.9 ms |            385,643 |    12.97 |    17.62 |    18.56 |      18.58 |    18.59 |
|       25000 |   61.9 ms |            403,899 |    29.14 |    46.14 |    47.53 |      47.55 |    47.55 |
|       50000 |  123.4 ms |            405,275 |    65.76 |    94.57 |    97.77 |      97.89 |    97.90 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.6 ms |            218,228 |     2.13 |     3.12 |     3.59 |       3.63 |     3.63 |
|        5000 |   15.0 ms |            332,937 |     7.64 |    10.67 |    11.05 |      11.06 |    11.06 |
|       10000 |   33.2 ms |            301,633 |    17.42 |    24.25 |    25.24 |      25.27 |    25.27 |
|       25000 |   90.7 ms |            275,499 |    51.88 |    77.00 |    80.13 |      80.29 |    80.30 |
|       50000 |  176.0 ms |            284,107 |    86.96 |   144.59 |   154.04 |     154.50 |   154.51 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.2 ms |             61,873 |     8.72 |    13.81 |    15.07 |      15.26 |    15.26 |
|        5000 |   66.6 ms |             75,129 |    31.79 |    59.00 |    64.51 |      64.94 |    65.02 |
|       10000 |  134.7 ms |             74,259 |    66.31 |   111.93 |   130.30 |     131.83 |   132.03 |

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
  • Raw Worker IPC Round-Trip      : 0.0177 ms/op
  • End-to-End Runtime Task Cost    : 0.0223 ms/op
  • Scheduler + Graph Overhead     : 0.0046 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               18,616 |       0.25 |       0.26 |       0.26 |       0.26 |
|         100 |     0.4 ms |              279,728 |       0.15 |       0.28 |       0.31 |       0.31 |
|         500 |     1.3 ms |              384,785 |       0.65 |       1.03 |       1.09 |       1.11 |
|        1000 |     2.3 ms |              431,142 |       1.18 |       1.87 |       2.04 |       2.07 |
|        5000 |    15.0 ms |              333,067 |       9.07 |      10.59 |      11.03 |      11.05 |
|       10000 |    23.4 ms |              427,891 |      11.63 |      16.72 |      17.37 |      17.58 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.77 MB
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
| 1 CPU + 1 IO  |       2 |   35.3 ms |            282,932 |    20.21 |    24.86 |    24.99 |    25.05 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   25.5 ms |            391,989 |    11.72 |    17.26 |    17.39 |    17.39 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   31.2 ms |            320,138 |    13.59 |    24.62 |    25.75 |    26.01 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   24.0 ms |            416,791 |    12.17 |    16.99 |    17.00 |    17.05 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 64.3 ms
  • Peak Throughput Rate       : 388,519 ops/sec
  • Latency Distribution       : p50: 30.26ms | p90: 48.15ms | p99: 49.28ms | p99.9: 49.35ms | Max: 49.37ms
  • Memory (RSS)               : Baseline: 94.4 MB | Peak: 107.0 MB | Cooldown: 83.3 MB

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
|        1000 |    6.8 ms |            147,501 |     3.77 |     4.94 |     5.76 |       5.85 |     5.85 |
|        5000 |   18.3 ms |            273,629 |     9.92 |    12.28 |    12.49 |      12.52 |    12.52 |
|       10000 |   25.9 ms |            385,643 |    12.97 |    17.62 |    18.56 |      18.58 |    18.59 |
|       25000 |   61.9 ms |            403,899 |    29.14 |    46.14 |    47.53 |      47.55 |    47.55 |
|       50000 |  123.4 ms |            405,275 |    65.76 |    94.57 |    97.77 |      97.89 |    97.90 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.6 ms |            218,228 |     2.13 |     3.12 |     3.59 |       3.63 |     3.63 |
|        5000 |   15.0 ms |            332,937 |     7.64 |    10.67 |    11.05 |      11.06 |    11.06 |
|       10000 |   33.2 ms |            301,633 |    17.42 |    24.25 |    25.24 |      25.27 |    25.27 |
|       25000 |   90.7 ms |            275,499 |    51.88 |    77.00 |    80.13 |      80.29 |    80.30 |
|       50000 |  176.0 ms |            284,107 |    86.96 |   144.59 |   154.04 |     154.50 |   154.51 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.2 ms |             61,873 |     8.72 |    13.81 |    15.07 |      15.26 |    15.26 |
|        5000 |   66.6 ms |             75,129 |    31.79 |    59.00 |    64.51 |      64.94 |    65.02 |
|       10000 |  134.7 ms |             74,259 |    66.31 |   111.93 |   130.30 |     131.83 |   132.03 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 171.2 MB
  • Settled Cooldown RSS   : 69.4 MB (Clean GC release)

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
| Yatta     |      80,638 |     1.00x |     4% | 1.36ms | 1.86ms | 2.16ms |
| Raw Bun   |      58,236 |     0.72x |    23% | 1.50ms | 3.06ms | 3.14ms |
| Hono      |      79,056 |     0.98x |    34% | 1.37ms | 1.91ms | 2.60ms |
| Elysia    |      67,139 |     0.83x |    11% | 1.65ms | 2.35ms | 3.89ms |
| Express   |      44,942 |     0.56x |    10% | 2.15ms | 3.67ms | 4.57ms |
| Fastify   |      61,914 |     0.77x |     4% | 1.69ms | 2.63ms | 3.32ms |
| Koa       |      49,234 |     0.61x |     9% | 2.01ms | 3.41ms | 4.23ms |

  Yatta dispatch adds about -4.8µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 34%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
