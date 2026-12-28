# Yatta Benchmarks

> Last run: `2026-12-28T15:12:16Z` · commit [`58dab11`](https://github.com/psrockstar098/yatta.js/commit/58dab11afffcbb5f8d625c408794cdda01948b29) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 59.4 ms
  • End-to-End Runtime Task Cost    : 0.0199 ms/op
  • Peak RSS Memory        : 138.4 MB
  • RSS Heap Memory             : 67.53 MB
  • Raw Worker IPC Round-Trip      : 0.0213 ms/op
  • Scheduler + Graph Overhead     : -0.0014 ms/op
  • Settled Cooldown RSS   : 58.8 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.39 MB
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
| Yatta     |      84,771 |     1.00x |     5% | 1.26ms | 1.70ms | 2.22ms |
| Raw Bun   |      71,673 |     0.85x |    20% | 1.28ms | 2.80ms | 2.96ms |
| Hono      |      85,712 |     1.01x |    11% | 1.25ms | 1.67ms | 2.15ms |
| Elysia    |      81,509 |     0.96x |    16% | 1.18ms | 2.23ms | 2.85ms |
| Express   |      49,774 |     0.59x |    11% | 2.03ms | 3.19ms | 4.08ms |
| Fastify   |      64,280 |     0.76x |     5% | 1.56ms | 2.47ms | 3.25ms |
| Koa       |      53,433 |     0.63x |    11% | 1.86ms | 2.92ms | 4.19ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,115 |       0.30 |       0.31 |       0.31 |       0.31 |
|         100 |     0.4 ms |              258,552 |       0.12 |       0.26 |       0.28 |       0.28 |
|         500 |     1.1 ms |              469,558 |       0.50 |       0.76 |       0.80 |       0.83 |
|        1000 |     1.8 ms |              570,616 |       0.92 |       1.41 |       1.44 |       1.46 |
|        5000 |    12.3 ms |              405,582 |       6.83 |       9.02 |       9.49 |       9.55 |
|       10000 |    23.8 ms |              419,509 |      10.98 |      17.39 |      18.08 |      18.12 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.7 ms |            176,461 |     2.71 |     3.35 |     3.71 |       3.81 |     3.81 |
|        5000 |   16.4 ms |            304,193 |     8.46 |    10.05 |    10.29 |      10.30 |    10.30 |
|       10000 |   27.2 ms |            367,818 |    15.11 |    19.79 |    20.84 |      20.95 |    20.97 |
|       25000 |   63.3 ms |            395,176 |    35.92 |    45.97 |    48.26 |      48.43 |    48.44 |
|       50000 |   98.1 ms |            509,873 |    48.73 |    75.02 |    80.11 |      80.15 |    80.15 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.7 ms |            213,110 |     1.81 |     2.31 |     2.58 |       2.82 |     2.82 |
|        5000 |   15.8 ms |            315,969 |     7.62 |    11.43 |    11.79 |      11.82 |    11.82 |
|       10000 |   36.5 ms |            273,946 |    18.63 |    30.41 |    30.66 |      31.06 |    31.07 |
|       25000 |   93.2 ms |            268,314 |    47.48 |    75.29 |    78.74 |      78.91 |    78.92 |
|       50000 |  168.7 ms |            296,422 |    81.93 |   137.49 |   149.40 |     149.71 |   149.71 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   14.8 ms |             67,538 |     7.61 |    12.83 |    13.98 |      14.10 |    14.10 |
|        5000 |   63.1 ms |             79,219 |    33.52 |    55.13 |    60.28 |      61.12 |    61.19 |
|       10000 |  161.5 ms |             61,934 |    97.44 |   145.72 |   156.20 |     157.72 |   157.90 |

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
  • End-to-End Runtime Task Cost    : 0.0199 ms/op
  • Scheduler + Graph Overhead     : -0.0014 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,115 |       0.30 |       0.31 |       0.31 |       0.31 |
|         100 |     0.4 ms |              258,552 |       0.12 |       0.26 |       0.28 |       0.28 |
|         500 |     1.1 ms |              469,558 |       0.50 |       0.76 |       0.80 |       0.83 |
|        1000 |     1.8 ms |              570,616 |       0.92 |       1.41 |       1.44 |       1.46 |
|        5000 |    12.3 ms |              405,582 |       6.83 |       9.02 |       9.49 |       9.55 |
|       10000 |    23.8 ms |              419,509 |      10.98 |      17.39 |      18.08 |      18.12 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.15 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 67.53 MB
  • V8/JSC Heap Used             : 13.39 MB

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
| 1 CPU + 1 IO  |       2 |   44.6 ms |            224,189 |    23.10 |    32.82 |    34.15 |    34.21 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   47.8 ms |            209,279 |    22.88 |    40.20 |    40.30 |    40.31 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   20.8 ms |            480,921 |    11.51 |    15.42 |    15.68 |    15.90 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   23.6 ms |            423,531 |    11.35 |    18.22 |    18.24 |    18.24 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 59.4 ms
  • Peak Throughput Rate       : 420,569 ops/sec
  • Latency Distribution       : p50: 29.12ms | p90: 44.46ms | p99: 45.44ms | p99.9: 45.58ms | Max: 45.59ms
  • Memory (RSS)               : Baseline: 97.3 MB | Peak: 109.4 MB | Cooldown: 83.0 MB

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
|        1000 |    5.7 ms |            176,461 |     2.71 |     3.35 |     3.71 |       3.81 |     3.81 |
|        5000 |   16.4 ms |            304,193 |     8.46 |    10.05 |    10.29 |      10.30 |    10.30 |
|       10000 |   27.2 ms |            367,818 |    15.11 |    19.79 |    20.84 |      20.95 |    20.97 |
|       25000 |   63.3 ms |            395,176 |    35.92 |    45.97 |    48.26 |      48.43 |    48.44 |
|       50000 |   98.1 ms |            509,873 |    48.73 |    75.02 |    80.11 |      80.15 |    80.15 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.7 ms |            213,110 |     1.81 |     2.31 |     2.58 |       2.82 |     2.82 |
|        5000 |   15.8 ms |            315,969 |     7.62 |    11.43 |    11.79 |      11.82 |    11.82 |
|       10000 |   36.5 ms |            273,946 |    18.63 |    30.41 |    30.66 |      31.06 |    31.07 |
|       25000 |   93.2 ms |            268,314 |    47.48 |    75.29 |    78.74 |      78.91 |    78.92 |
|       50000 |  168.7 ms |            296,422 |    81.93 |   137.49 |   149.40 |     149.71 |   149.71 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   14.8 ms |             67,538 |     7.61 |    12.83 |    13.98 |      14.10 |    14.10 |
|        5000 |   63.1 ms |             79,219 |    33.52 |    55.13 |    60.28 |      61.12 |    61.19 |
|       10000 |  161.5 ms |             61,934 |    97.44 |   145.72 |   156.20 |     157.72 |   157.90 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 138.4 MB
  • Settled Cooldown RSS   : 58.8 MB (Clean GC release)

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
| Yatta     |      84,771 |     1.00x |     5% | 1.26ms | 1.70ms | 2.22ms |
| Raw Bun   |      71,673 |     0.85x |    20% | 1.28ms | 2.80ms | 2.96ms |
| Hono      |      85,712 |     1.01x |    11% | 1.25ms | 1.67ms | 2.15ms |
| Elysia    |      81,509 |     0.96x |    16% | 1.18ms | 2.23ms | 2.85ms |
| Express   |      49,774 |     0.59x |    11% | 2.03ms | 3.19ms | 4.08ms |
| Fastify   |      64,280 |     0.76x |     5% | 1.56ms | 2.47ms | 3.25ms |
| Koa       |      53,433 |     0.63x |    11% | 1.86ms | 2.92ms | 4.19ms |

  Yatta vs Raw Bun gap (15%) is inside run-to-run spread (Yatta 5%, Raw 20%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 20%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
