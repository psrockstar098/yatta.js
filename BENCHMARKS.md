# Yatta Benchmarks

> Last run: `2026-12-29T15:36:33Z` · commit [`79ec853`](https://github.com/psrockstar098/yatta.js/commit/79ec85397c623225c202d2de0fcbb107c959852f) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 55.9 ms
  • End-to-End Runtime Task Cost    : 0.0297 ms/op
  • Peak RSS Memory        : 76.5 MB
  • RSS Heap Memory             : 74.23 MB
  • Raw Worker IPC Round-Trip      : 0.0211 ms/op
  • Scheduler + Graph Overhead     : 0.0086 ms/op
  • Settled Cooldown RSS   : 68.1 MB (Clean GC release)
  • V8/JSC Heap Used             : 5.11 MB
  • Worker Fleet Event Loop Lag : 10.14 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      85,076 |     1.00x |    35% | 1.31ms | 1.92ms | 2.47ms |
| Yatta Native |      26,238 |     0.31x |     2% | 3.78ms | 4.37ms | 5.00ms |
| Yatta Native Fast |      39,117 |     0.46x |     1% | 2.33ms | 2.57ms | 6.48ms |
| Raw Bun   |      98,780 |     1.16x |     6% | 1.13ms | 1.52ms | 2.20ms |
| Hono      |      85,075 |     1.00x |     8% | 1.31ms | 1.94ms | 2.31ms |
| Elysia    |      94,164 |     1.11x |     4% | 1.18ms | 1.52ms | 2.26ms |
| Express   |      38,363 |     0.45x |     1% | 2.74ms | 4.32ms | 5.82ms |
| Fastify   |      50,832 |     0.60x |     6% | 2.08ms | 3.45ms | 5.21ms |
| Koa       |      40,550 |     0.48x |     7% | 2.59ms | 4.12ms | 4.94ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,049 |       0.69 |       0.71 |       0.71 |       0.71 |
|         100 |     0.5 ms |              196,681 |       0.44 |       0.50 |       0.51 |       0.51 |
|         500 |     1.4 ms |              369,302 |       1.15 |       1.33 |       1.35 |       1.35 |
|        1000 |     3.2 ms |              312,408 |       2.85 |       3.18 |       3.19 |       3.20 |
|        5000 |    14.7 ms |              339,593 |      11.53 |      14.56 |      14.69 |      14.72 |
|       10000 |    23.3 ms |              429,531 |      14.67 |      23.00 |      23.23 |      23.28 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.1 ms |            163,502 |     5.54 |     5.93 |     6.08 |       6.11 |     6.11 |
|        5000 |   18.5 ms |            269,964 |    13.97 |    18.18 |    18.49 |      18.51 |    18.51 |
|       10000 |   31.2 ms |            320,135 |    22.58 |    30.54 |    31.18 |      31.23 |    31.23 |
|       25000 |   55.4 ms |            451,333 |    37.77 |    53.01 |    55.27 |      55.37 |    55.38 |
|       50000 |  107.2 ms |            466,560 |    64.97 |   100.18 |   106.84 |     107.12 |   107.16 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.3 ms |            189,906 |     4.70 |     5.17 |     5.25 |       5.26 |     5.26 |
|        5000 |   17.8 ms |            280,436 |    12.93 |    17.31 |    17.78 |      17.82 |    17.82 |
|       10000 |   36.0 ms |            277,682 |    22.86 |    34.72 |    35.93 |      36.00 |    36.01 |
|       25000 |   94.6 ms |            264,135 |    55.96 |    87.62 |    94.29 |      94.60 |    94.64 |
|       50000 |  201.6 ms |            248,072 |   108.95 |   179.61 |   200.67 |     201.47 |   201.55 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   36.8 ms |             27,203 |    20.43 |    33.62 |    36.46 |      36.75 |    36.75 |
|        5000 |  167.4 ms |             29,864 |    91.54 |   155.43 |   166.24 |     167.32 |   167.42 |
|       10000 |  358.7 ms |             27,877 |   178.30 |   321.77 |   356.20 |     358.50 |   358.72 |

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
  • Raw Worker IPC Round-Trip      : 0.0211 ms/op
  • End-to-End Runtime Task Cost    : 0.0297 ms/op
  • Scheduler + Graph Overhead     : 0.0086 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,049 |       0.69 |       0.71 |       0.71 |       0.71 |
|         100 |     0.5 ms |              196,681 |       0.44 |       0.50 |       0.51 |       0.51 |
|         500 |     1.4 ms |              369,302 |       1.15 |       1.33 |       1.35 |       1.35 |
|        1000 |     3.2 ms |              312,408 |       2.85 |       3.18 |       3.19 |       3.20 |
|        5000 |    14.7 ms |              339,593 |      11.53 |      14.56 |      14.69 |      14.72 |
|       10000 |    23.3 ms |              429,531 |      14.67 |      23.00 |      23.23 |      23.28 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.14 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 74.23 MB
  • V8/JSC Heap Used             : 5.11 MB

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
| 1 CPU + 1 IO  |       2 |   39.5 ms |            253,440 |    21.25 |    39.06 |    39.39 |    39.45 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   32.1 ms |            311,394 |    22.39 |    31.82 |    32.06 |    32.11 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   27.1 ms |            369,676 |    15.87 |    26.37 |    26.91 |    27.04 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   20.0 ms |            499,669 |    11.91 |    19.63 |    19.84 |    20.01 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 3 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 55.9 ms
  • Peak Throughput Rate       : 447,339 ops/sec
  • Latency Distribution       : p50: 36.85ms | p90: 54.94ms | p99: 55.76ms | p99.9: 55.86ms | Max: 55.88ms
  • Memory (RSS)               : Baseline: 75.6 MB | Peak: 101.4 MB | Cooldown: 80.6 MB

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
|        1000 |    6.1 ms |            163,502 |     5.54 |     5.93 |     6.08 |       6.11 |     6.11 |
|        5000 |   18.5 ms |            269,964 |    13.97 |    18.18 |    18.49 |      18.51 |    18.51 |
|       10000 |   31.2 ms |            320,135 |    22.58 |    30.54 |    31.18 |      31.23 |    31.23 |
|       25000 |   55.4 ms |            451,333 |    37.77 |    53.01 |    55.27 |      55.37 |    55.38 |
|       50000 |  107.2 ms |            466,560 |    64.97 |   100.18 |   106.84 |     107.12 |   107.16 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.3 ms |            189,906 |     4.70 |     5.17 |     5.25 |       5.26 |     5.26 |
|        5000 |   17.8 ms |            280,436 |    12.93 |    17.31 |    17.78 |      17.82 |    17.82 |
|       10000 |   36.0 ms |            277,682 |    22.86 |    34.72 |    35.93 |      36.00 |    36.01 |
|       25000 |   94.6 ms |            264,135 |    55.96 |    87.62 |    94.29 |      94.60 |    94.64 |
|       50000 |  201.6 ms |            248,072 |   108.95 |   179.61 |   200.67 |     201.47 |   201.55 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   36.8 ms |             27,203 |    20.43 |    33.62 |    36.46 |      36.75 |    36.75 |
|        5000 |  167.4 ms |             29,864 |    91.54 |   155.43 |   166.24 |     167.32 |   167.42 |
|       10000 |  358.7 ms |             27,877 |   178.30 |   321.77 |   356.20 |     358.50 |   358.72 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 76.5 MB
  • Settled Cooldown RSS   : 68.1 MB (Clean GC release)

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
| Yatta     |      85,076 |     1.00x |    35% | 1.31ms | 1.92ms | 2.47ms |
| Yatta Native |      26,238 |     0.31x |     2% | 3.78ms | 4.37ms | 5.00ms |
| Yatta Native Fast |      39,117 |     0.46x |     1% | 2.33ms | 2.57ms | 6.48ms |
| Raw Bun   |      98,780 |     1.16x |     6% | 1.13ms | 1.52ms | 2.20ms |
| Hono      |      85,075 |     1.00x |     8% | 1.31ms | 1.94ms | 2.31ms |
| Elysia    |      94,164 |     1.11x |     4% | 1.18ms | 1.52ms | 2.26ms |
| Express   |      38,363 |     0.45x |     1% | 2.74ms | 4.32ms | 5.82ms |
| Fastify   |      50,832 |     0.60x |     6% | 2.08ms | 3.45ms | 5.21ms |
| Koa       |      40,550 |     0.48x |     7% | 2.59ms | 4.12ms | 4.94ms |

  Yatta vs Raw Bun gap (16%) is inside run-to-run spread (Yatta 35%, Raw 6%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 35%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
