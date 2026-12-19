# Yatta Benchmarks

> Last run: `2026-12-19T19:16:05Z` · commit [`05e84c7`](https://github.com/psrockstar098/yatta.js/commit/05e84c7cfb7b1d52135cb69f7a0e8c4f46a8c8a8) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 73.2 ms
  • End-to-End Runtime Task Cost    : 0.0191 ms/op
  • Peak RSS Memory        : 179.3 MB
  • RSS Heap Memory             : 69.65 MB
  • Raw Worker IPC Round-Trip      : 0.0210 ms/op
  • Scheduler + Graph Overhead     : -0.0019 ms/op
  • Settled Cooldown RSS   : 62.5 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.41 MB
  • Worker Fleet Event Loop Lag : 10.78 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      76,362 |     1.00x |     4% | 1.43ms | 1.96ms | 2.32ms |
| Raw Bun   |      63,169 |     0.83x |    12% | 1.45ms | 3.06ms | 3.14ms |
| Hono      |      78,285 |     1.03x |     4% | 1.37ms | 1.95ms | 2.72ms |
| Elysia    |      75,907 |     0.99x |     9% | 1.29ms | 2.56ms | 3.11ms |
| Express   |      45,514 |     0.60x |     5% | 2.28ms | 3.67ms | 4.58ms |
| Fastify   |      59,483 |     0.78x |     2% | 1.76ms | 2.77ms | 3.45ms |
| Koa       |      46,104 |     0.60x |     9% | 2.14ms | 3.69ms | 4.62ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     1.0 ms |               10,375 |       0.22 |       0.43 |       0.43 |       0.43 |
|         100 |     1.5 ms |               67,134 |       0.55 |       0.91 |       1.00 |       1.00 |
|         500 |     3.0 ms |              166,148 |       1.07 |       2.61 |       2.82 |       2.84 |
|        1000 |     3.3 ms |              306,426 |       1.53 |       2.93 |       2.97 |       2.99 |
|        5000 |    18.6 ms |              268,478 |       9.07 |      12.62 |      12.76 |      12.77 |
|       10000 |    41.1 ms |              243,108 |      17.70 |      32.99 |      33.34 |      33.35 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.7 ms |             78,955 |     6.83 |     8.41 |    10.95 |      11.27 |    11.27 |
|        5000 |   24.4 ms |            204,615 |    11.70 |    15.27 |    15.56 |      15.57 |    15.57 |
|       10000 |   45.9 ms |            217,885 |    24.83 |    33.23 |    33.73 |      33.75 |    33.75 |
|       25000 |   82.6 ms |            302,628 |    36.25 |    59.66 |    63.97 |      64.14 |    64.15 |
|       50000 |  196.3 ms |            254,651 |   103.57 |   154.75 |   165.26 |     165.49 |   165.49 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.5 ms |            154,569 |     2.84 |     3.44 |     3.62 |       3.81 |     3.81 |
|        5000 |   24.3 ms |            206,178 |    11.25 |    16.50 |    17.26 |      17.28 |    17.36 |
|       10000 |   46.5 ms |            215,118 |    23.26 |    35.73 |    36.43 |      36.48 |    36.48 |
|       25000 |  106.9 ms |            233,886 |    55.36 |    88.44 |    93.74 |      94.72 |    94.81 |
|       50000 |  251.6 ms |            198,692 |   132.51 |   206.50 |   215.52 |     216.79 |   220.95 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   17.8 ms |             56,093 |     9.54 |    14.62 |    16.43 |      16.67 |    16.67 |
|        5000 |   59.8 ms |             83,629 |    31.44 |    51.96 |    56.86 |      57.84 |    57.94 |
|       10000 |  132.8 ms |             75,306 |    61.82 |   113.57 |   127.36 |     129.44 |   129.64 |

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
  • Raw Worker IPC Round-Trip      : 0.0210 ms/op
  • End-to-End Runtime Task Cost    : 0.0191 ms/op
  • Scheduler + Graph Overhead     : -0.0019 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     1.0 ms |               10,375 |       0.22 |       0.43 |       0.43 |       0.43 |
|         100 |     1.5 ms |               67,134 |       0.55 |       0.91 |       1.00 |       1.00 |
|         500 |     3.0 ms |              166,148 |       1.07 |       2.61 |       2.82 |       2.84 |
|        1000 |     3.3 ms |              306,426 |       1.53 |       2.93 |       2.97 |       2.99 |
|        5000 |    18.6 ms |              268,478 |       9.07 |      12.62 |      12.76 |      12.77 |
|       10000 |    41.1 ms |              243,108 |      17.70 |      32.99 |      33.34 |      33.35 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.78 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.65 MB
  • V8/JSC Heap Used             : 13.41 MB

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
| 1 CPU + 1 IO  |       2 |   51.4 ms |            194,669 |    25.82 |    38.48 |    39.37 |    39.48 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   34.2 ms |            292,538 |    20.37 |    24.71 |    24.79 |    24.80 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   28.4 ms |            351,890 |    14.74 |    21.30 |    21.68 |    21.78 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   35.8 ms |            279,666 |    19.71 |    29.09 |    29.12 |    29.13 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 73.2 ms
  • Peak Throughput Rate       : 341,540 ops/sec
  • Latency Distribution       : p50: 35.04ms | p90: 57.21ms | p99: 57.57ms | p99.9: 57.79ms | Max: 57.84ms
  • Memory (RSS)               : Baseline: 94.3 MB | Peak: 111.4 MB | Cooldown: 57.0 MB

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
|        1000 |   12.7 ms |             78,955 |     6.83 |     8.41 |    10.95 |      11.27 |    11.27 |
|        5000 |   24.4 ms |            204,615 |    11.70 |    15.27 |    15.56 |      15.57 |    15.57 |
|       10000 |   45.9 ms |            217,885 |    24.83 |    33.23 |    33.73 |      33.75 |    33.75 |
|       25000 |   82.6 ms |            302,628 |    36.25 |    59.66 |    63.97 |      64.14 |    64.15 |
|       50000 |  196.3 ms |            254,651 |   103.57 |   154.75 |   165.26 |     165.49 |   165.49 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.5 ms |            154,569 |     2.84 |     3.44 |     3.62 |       3.81 |     3.81 |
|        5000 |   24.3 ms |            206,178 |    11.25 |    16.50 |    17.26 |      17.28 |    17.36 |
|       10000 |   46.5 ms |            215,118 |    23.26 |    35.73 |    36.43 |      36.48 |    36.48 |
|       25000 |  106.9 ms |            233,886 |    55.36 |    88.44 |    93.74 |      94.72 |    94.81 |
|       50000 |  251.6 ms |            198,692 |   132.51 |   206.50 |   215.52 |     216.79 |   220.95 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   17.8 ms |             56,093 |     9.54 |    14.62 |    16.43 |      16.67 |    16.67 |
|        5000 |   59.8 ms |             83,629 |    31.44 |    51.96 |    56.86 |      57.84 |    57.94 |
|       10000 |  132.8 ms |             75,306 |    61.82 |   113.57 |   127.36 |     129.44 |   129.64 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 179.3 MB
  • Settled Cooldown RSS   : 62.5 MB (Clean GC release)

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
| Yatta     |      76,362 |     1.00x |     4% | 1.43ms | 1.96ms | 2.32ms |
| Raw Bun   |      63,169 |     0.83x |    12% | 1.45ms | 3.06ms | 3.14ms |
| Hono      |      78,285 |     1.03x |     4% | 1.37ms | 1.95ms | 2.72ms |
| Elysia    |      75,907 |     0.99x |     9% | 1.29ms | 2.56ms | 3.11ms |
| Express   |      45,514 |     0.60x |     5% | 2.28ms | 3.67ms | 4.58ms |
| Fastify   |      59,483 |     0.78x |     2% | 1.76ms | 2.77ms | 3.45ms |
| Koa       |      46,104 |     0.60x |     9% | 2.14ms | 3.69ms | 4.62ms |

  Yatta dispatch adds about -2.7µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
