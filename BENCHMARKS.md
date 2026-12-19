# Yatta Benchmarks

> Last run: `2026-12-19T15:48:01Z` · commit [`bd663ad`](https://github.com/psrockstar098/yatta.js/commit/bd663ad7009616d48a8726d0ed63191f55be9c61) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 58.7 ms
  • End-to-End Runtime Task Cost    : 0.0255 ms/op
  • Peak RSS Memory        : 183.4 MB
  • RSS Heap Memory             : 69.96 MB
  • Raw Worker IPC Round-Trip      : 0.0172 ms/op
  • Scheduler + Graph Overhead     : 0.0083 ms/op
  • Settled Cooldown RSS   : 58.1 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.53 MB
  • Worker Fleet Event Loop Lag : 10.15 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      76,702 |     1.00x |     4% | 1.46ms | 1.78ms | 2.18ms |
| Raw Bun   |      64,611 |     0.84x |    20% | 1.42ms | 3.08ms | 3.16ms |
| Hono      |      77,667 |     1.01x |    36% | 1.31ms | 2.09ms | 3.07ms |
| Elysia    |      72,895 |     0.95x |    15% | 1.32ms | 2.88ms | 3.14ms |
| Express   |      44,975 |     0.59x |     2% | 2.32ms | 3.67ms | 4.83ms |
| Fastify   |      57,434 |     0.75x |     5% | 1.84ms | 2.89ms | 3.37ms |
| Koa       |      45,261 |     0.59x |    12% | 2.28ms | 3.68ms | 4.64ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               15,101 |       0.31 |       0.32 |       0.32 |       0.32 |
|         100 |     0.8 ms |              132,168 |       0.34 |       0.41 |       0.44 |       0.44 |
|         500 |     1.7 ms |              287,130 |       0.66 |       1.02 |       1.08 |       1.20 |
|        1000 |     2.2 ms |              455,809 |       1.09 |       1.78 |       1.87 |       1.90 |
|        5000 |    18.0 ms |              278,357 |      10.74 |      13.33 |      13.46 |      13.52 |
|       10000 |    29.8 ms |              335,218 |      14.39 |      22.53 |      22.95 |      23.15 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.6 ms |            116,188 |     3.50 |     5.11 |     7.56 |       7.67 |     7.67 |
|        5000 |   16.6 ms |            300,561 |     7.93 |    10.52 |    10.75 |      10.77 |    10.77 |
|       10000 |   32.1 ms |            311,338 |    15.84 |    23.66 |    23.79 |      23.80 |    23.80 |
|       25000 |   76.5 ms |            326,867 |    35.06 |    56.88 |    59.88 |      59.93 |    59.93 |
|       50000 |  126.7 ms |            394,785 |    62.15 |    96.50 |   103.30 |     103.34 |   103.35 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.5 ms |            154,185 |     2.67 |     3.24 |     3.47 |       3.76 |     3.76 |
|        5000 |   19.9 ms |            251,585 |     9.45 |    14.76 |    15.21 |      15.22 |    15.22 |
|       10000 |   40.5 ms |            246,924 |    21.23 |    34.07 |    34.99 |      35.02 |    35.02 |
|       25000 |   96.4 ms |            259,338 |    56.45 |    80.61 |    84.28 |      84.41 |    84.42 |
|       50000 |  201.1 ms |            248,587 |   101.57 |   158.96 |   175.89 |     176.34 |   176.36 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   15.7 ms |             63,760 |     8.65 |    13.59 |    14.78 |      14.90 |    14.90 |
|        5000 |   66.2 ms |             75,567 |    33.67 |    58.37 |    63.78 |      64.32 |    64.39 |
|       10000 |  134.6 ms |             74,277 |    66.73 |   115.68 |   130.83 |     132.01 |   132.19 |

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
  • Raw Worker IPC Round-Trip      : 0.0172 ms/op
  • End-to-End Runtime Task Cost    : 0.0255 ms/op
  • Scheduler + Graph Overhead     : 0.0083 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               15,101 |       0.31 |       0.32 |       0.32 |       0.32 |
|         100 |     0.8 ms |              132,168 |       0.34 |       0.41 |       0.44 |       0.44 |
|         500 |     1.7 ms |              287,130 |       0.66 |       1.02 |       1.08 |       1.20 |
|        1000 |     2.2 ms |              455,809 |       1.09 |       1.78 |       1.87 |       1.90 |
|        5000 |    18.0 ms |              278,357 |      10.74 |      13.33 |      13.46 |      13.52 |
|       10000 |    29.8 ms |              335,218 |      14.39 |      22.53 |      22.95 |      23.15 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.15 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.96 MB
  • V8/JSC Heap Used             : 13.53 MB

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
| 1 CPU + 1 IO  |       2 |   39.3 ms |            254,729 |    17.69 |    25.95 |    27.07 |    27.09 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   29.8 ms |            335,779 |    16.49 |    21.83 |    22.02 |    22.05 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   25.5 ms |            392,574 |    12.03 |    18.62 |    19.64 |    19.75 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   25.0 ms |            400,175 |    10.76 |    19.01 |    19.03 |    19.05 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 58.7 ms
  • Peak Throughput Rate       : 426,061 ops/sec
  • Latency Distribution       : p50: 28.03ms | p90: 44.06ms | p99: 45.75ms | p99.9: 45.82ms | Max: 45.83ms
  • Memory (RSS)               : Baseline: 94.9 MB | Peak: 109.3 MB | Cooldown: 82.9 MB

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
|        1000 |    8.6 ms |            116,188 |     3.50 |     5.11 |     7.56 |       7.67 |     7.67 |
|        5000 |   16.6 ms |            300,561 |     7.93 |    10.52 |    10.75 |      10.77 |    10.77 |
|       10000 |   32.1 ms |            311,338 |    15.84 |    23.66 |    23.79 |      23.80 |    23.80 |
|       25000 |   76.5 ms |            326,867 |    35.06 |    56.88 |    59.88 |      59.93 |    59.93 |
|       50000 |  126.7 ms |            394,785 |    62.15 |    96.50 |   103.30 |     103.34 |   103.35 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.5 ms |            154,185 |     2.67 |     3.24 |     3.47 |       3.76 |     3.76 |
|        5000 |   19.9 ms |            251,585 |     9.45 |    14.76 |    15.21 |      15.22 |    15.22 |
|       10000 |   40.5 ms |            246,924 |    21.23 |    34.07 |    34.99 |      35.02 |    35.02 |
|       25000 |   96.4 ms |            259,338 |    56.45 |    80.61 |    84.28 |      84.41 |    84.42 |
|       50000 |  201.1 ms |            248,587 |   101.57 |   158.96 |   175.89 |     176.34 |   176.36 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   15.7 ms |             63,760 |     8.65 |    13.59 |    14.78 |      14.90 |    14.90 |
|        5000 |   66.2 ms |             75,567 |    33.67 |    58.37 |    63.78 |      64.32 |    64.39 |
|       10000 |  134.6 ms |             74,277 |    66.73 |   115.68 |   130.83 |     132.01 |   132.19 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 183.4 MB
  • Settled Cooldown RSS   : 58.1 MB (Clean GC release)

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
| Yatta     |      76,702 |     1.00x |     4% | 1.46ms | 1.78ms | 2.18ms |
| Raw Bun   |      64,611 |     0.84x |    20% | 1.42ms | 3.08ms | 3.16ms |
| Hono      |      77,667 |     1.01x |    36% | 1.31ms | 2.09ms | 3.07ms |
| Elysia    |      72,895 |     0.95x |    15% | 1.32ms | 2.88ms | 3.14ms |
| Express   |      44,975 |     0.59x |     2% | 2.32ms | 3.67ms | 4.83ms |
| Fastify   |      57,434 |     0.75x |     5% | 1.84ms | 2.89ms | 3.37ms |
| Koa       |      45,261 |     0.59x |    12% | 2.28ms | 3.68ms | 4.64ms |

  Yatta vs Raw Bun gap (16%) is inside run-to-run spread (Yatta 4%, Raw 20%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 36%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
