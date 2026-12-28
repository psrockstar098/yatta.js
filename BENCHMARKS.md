# Yatta Benchmarks

> Last run: `2026-12-28T19:07:35Z` · commit [`555a874`](https://github.com/psrockstar098/yatta.js/commit/555a874e346e2dbdb997c8c18ee385150f44c8b4) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 56.8 ms
  • End-to-End Runtime Task Cost    : 0.0243 ms/op
  • Peak RSS Memory        : 130.7 MB
  • RSS Heap Memory             : 69.13 MB
  • Raw Worker IPC Round-Trip      : 0.0154 ms/op
  • Scheduler + Graph Overhead     : 0.0089 ms/op
  • Settled Cooldown RSS   : 59.4 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.35 MB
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
| Yatta     |      75,878 |     1.00x |     2% | 1.40ms | 2.11ms | 2.52ms |
| Raw Bun   |      62,608 |     0.83x |    18% | 1.71ms | 2.99ms | 3.92ms |
| Hono      |      79,516 |     1.05x |    34% | 1.38ms | 1.88ms | 2.37ms |
| Elysia    |      74,287 |     0.98x |    16% | 1.31ms | 2.69ms | 3.10ms |
| Express   |      44,842 |     0.59x |     6% | 2.34ms | 3.48ms | 4.66ms |
| Fastify   |      60,334 |     0.80x |    10% | 1.74ms | 2.69ms | 3.31ms |
| Koa       |      48,889 |     0.64x |     8% | 2.13ms | 3.21ms | 4.05ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               17,114 |       0.26 |       0.27 |       0.27 |       0.27 |
|         100 |     0.7 ms |              137,095 |       0.22 |       0.36 |       0.39 |       0.39 |
|         500 |     1.3 ms |              379,097 |       0.61 |       1.04 |       1.09 |       1.10 |
|        1000 |     2.3 ms |              438,372 |       1.19 |       1.87 |       1.96 |       1.99 |
|        5000 |    13.9 ms |              360,149 |       7.51 |       9.67 |       9.70 |       9.71 |
|       10000 |    25.6 ms |              390,707 |      13.98 |      18.30 |      18.71 |      18.92 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.0 ms |            142,926 |     3.13 |     3.91 |     4.07 |       4.10 |     4.10 |
|        5000 |   17.2 ms |            291,087 |     8.65 |    11.39 |    11.49 |      11.51 |    11.51 |
|       10000 |   28.7 ms |            348,488 |    13.25 |    21.49 |    21.93 |      22.00 |    22.00 |
|       25000 |   61.7 ms |            405,111 |    28.87 |    45.20 |    47.48 |      47.63 |    47.64 |
|       50000 |  111.2 ms |            449,709 |    50.82 |    82.01 |    87.80 |      88.04 |    88.05 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.0 ms |            166,928 |     2.69 |     3.36 |     3.86 |       3.93 |     3.93 |
|        5000 |   14.8 ms |            338,670 |     8.03 |    11.18 |    11.63 |      11.65 |    11.65 |
|       10000 |   35.7 ms |            280,009 |    18.44 |    29.10 |    29.77 |      29.80 |    29.80 |
|       25000 |   93.3 ms |            267,861 |    52.91 |    76.64 |    81.00 |      81.08 |    81.08 |
|       50000 |  182.5 ms |            273,953 |    91.13 |   150.71 |   159.86 |     160.01 |   160.02 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.2 ms |             61,619 |     8.77 |    14.22 |    15.45 |      15.59 |    15.59 |
|        5000 |   68.5 ms |             73,016 |    35.28 |    58.93 |    64.41 |      65.20 |    65.28 |
|       10000 |  128.9 ms |             77,555 |    59.74 |   108.89 |   124.53 |     126.18 |   126.36 |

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
  • Raw Worker IPC Round-Trip      : 0.0154 ms/op
  • End-to-End Runtime Task Cost    : 0.0243 ms/op
  • Scheduler + Graph Overhead     : 0.0089 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               17,114 |       0.26 |       0.27 |       0.27 |       0.27 |
|         100 |     0.7 ms |              137,095 |       0.22 |       0.36 |       0.39 |       0.39 |
|         500 |     1.3 ms |              379,097 |       0.61 |       1.04 |       1.09 |       1.10 |
|        1000 |     2.3 ms |              438,372 |       1.19 |       1.87 |       1.96 |       1.99 |
|        5000 |    13.9 ms |              360,149 |       7.51 |       9.67 |       9.70 |       9.71 |
|       10000 |    25.6 ms |              390,707 |      13.98 |      18.30 |      18.71 |      18.92 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.13 MB
  • V8/JSC Heap Used             : 13.35 MB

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
| 1 CPU + 1 IO  |       2 |   39.8 ms |            251,559 |    22.13 |    29.31 |    30.16 |    30.29 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   28.0 ms |            356,978 |    13.84 |    20.32 |    21.08 |    21.11 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   25.3 ms |            395,339 |    11.47 |    18.69 |    19.81 |    19.83 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   22.6 ms |            441,546 |     9.65 |    16.99 |    17.11 |    17.13 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 56.8 ms
  • Peak Throughput Rate       : 440,064 ops/sec
  • Latency Distribution       : p50: 28.08ms | p90: 43.61ms | p99: 44.80ms | p99.9: 45.05ms | Max: 45.08ms
  • Memory (RSS)               : Baseline: 92.2 MB | Peak: 105.2 MB | Cooldown: 72.9 MB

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
|        1000 |    7.0 ms |            142,926 |     3.13 |     3.91 |     4.07 |       4.10 |     4.10 |
|        5000 |   17.2 ms |            291,087 |     8.65 |    11.39 |    11.49 |      11.51 |    11.51 |
|       10000 |   28.7 ms |            348,488 |    13.25 |    21.49 |    21.93 |      22.00 |    22.00 |
|       25000 |   61.7 ms |            405,111 |    28.87 |    45.20 |    47.48 |      47.63 |    47.64 |
|       50000 |  111.2 ms |            449,709 |    50.82 |    82.01 |    87.80 |      88.04 |    88.05 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.0 ms |            166,928 |     2.69 |     3.36 |     3.86 |       3.93 |     3.93 |
|        5000 |   14.8 ms |            338,670 |     8.03 |    11.18 |    11.63 |      11.65 |    11.65 |
|       10000 |   35.7 ms |            280,009 |    18.44 |    29.10 |    29.77 |      29.80 |    29.80 |
|       25000 |   93.3 ms |            267,861 |    52.91 |    76.64 |    81.00 |      81.08 |    81.08 |
|       50000 |  182.5 ms |            273,953 |    91.13 |   150.71 |   159.86 |     160.01 |   160.02 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.2 ms |             61,619 |     8.77 |    14.22 |    15.45 |      15.59 |    15.59 |
|        5000 |   68.5 ms |             73,016 |    35.28 |    58.93 |    64.41 |      65.20 |    65.28 |
|       10000 |  128.9 ms |             77,555 |    59.74 |   108.89 |   124.53 |     126.18 |   126.36 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 130.7 MB
  • Settled Cooldown RSS   : 59.4 MB (Clean GC release)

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
| Yatta     |      75,878 |     1.00x |     2% | 1.40ms | 2.11ms | 2.52ms |
| Raw Bun   |      62,608 |     0.83x |    18% | 1.71ms | 2.99ms | 3.92ms |
| Hono      |      79,516 |     1.05x |    34% | 1.38ms | 1.88ms | 2.37ms |
| Elysia    |      74,287 |     0.98x |    16% | 1.31ms | 2.69ms | 3.10ms |
| Express   |      44,842 |     0.59x |     6% | 2.34ms | 3.48ms | 4.66ms |
| Fastify   |      60,334 |     0.80x |    10% | 1.74ms | 2.69ms | 3.31ms |
| Koa       |      48,889 |     0.64x |     8% | 2.13ms | 3.21ms | 4.05ms |

  Yatta vs Raw Bun gap (17%) is inside run-to-run spread (Yatta 2%, Raw 18%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 34%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
