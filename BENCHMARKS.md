# Yatta Benchmarks

> Last run: `2026-12-28T01:49:22Z` · commit [`dda7d78`](https://github.com/psrockstar098/yatta.js/commit/dda7d783be7c53fce1dd160747a5fd27defb5ed6) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 61.7 ms
  • End-to-End Runtime Task Cost    : 0.0322 ms/op
  • Peak RSS Memory        : 170.3 MB
  • RSS Heap Memory             : 65.21 MB
  • Raw Worker IPC Round-Trip      : 0.0256 ms/op
  • Scheduler + Graph Overhead     : 0.0066 ms/op
  • Settled Cooldown RSS   : 134.1 MB (Clean GC release)
  • V8/JSC Heap Used             : 8.08 MB
  • Worker Fleet Event Loop Lag : 10.13 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      83,816 |     1.00x |    15% | 1.34ms | 2.03ms | 2.28ms |
| Raw Bun   |     103,808 |     1.24x |    38% | 1.10ms | 1.30ms | 1.98ms |
| Hono      |      88,786 |     1.06x |    31% | 1.28ms | 1.63ms | 2.39ms |
| Elysia    |      97,711 |     1.17x |    29% | 1.14ms | 1.62ms | 2.17ms |
| Express   |      42,034 |     0.50x |     3% | 2.47ms | 3.96ms | 5.02ms |
| Fastify   |      56,533 |     0.67x |     6% | 1.93ms | 3.10ms | 3.75ms |
| Koa       |      44,250 |     0.53x |     6% | 2.38ms | 3.84ms | 4.71ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               13,728 |       0.34 |       0.37 |       0.37 |       0.37 |
|         100 |     0.5 ms |              221,973 |       0.20 |       0.35 |       0.37 |       0.37 |
|         500 |     1.5 ms |              337,035 |       0.71 |       1.17 |       1.28 |       1.30 |
|        1000 |     3.1 ms |              318,113 |       1.38 |       1.79 |       1.86 |       1.90 |
|        5000 |    17.2 ms |              290,387 |       9.48 |      12.42 |      12.75 |      12.80 |
|       10000 |    33.2 ms |              300,831 |      14.83 |      25.20 |      25.44 |      25.46 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.3 ms |            119,803 |     4.82 |     6.10 |     7.17 |       7.29 |     7.29 |
|        5000 |   18.0 ms |            277,430 |     8.88 |    10.42 |    10.58 |      10.59 |    10.59 |
|       10000 |   36.8 ms |            272,074 |    17.24 |    24.22 |    24.41 |      24.45 |    24.46 |
|       25000 |   52.8 ms |            473,576 |    21.76 |    36.45 |    37.33 |      37.48 |    37.49 |
|       50000 |   90.1 ms |            554,735 |    43.14 |    60.71 |    66.12 |      66.18 |    66.18 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.9 ms |            145,055 |     2.78 |     4.02 |     4.72 |       4.79 |     4.79 |
|        5000 |   17.4 ms |            287,356 |     7.48 |    10.50 |    11.73 |      11.74 |    11.74 |
|       10000 |   32.7 ms |            305,431 |    15.58 |    24.36 |    25.61 |      25.87 |    25.89 |
|       25000 |   92.1 ms |            271,335 |    48.00 |    74.48 |    77.37 |      77.56 |    77.57 |
|       50000 |  163.3 ms |            306,126 |    81.54 |   120.74 |   129.48 |     129.87 |   129.88 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   19.6 ms |             51,059 |    11.25 |    17.04 |    18.38 |      18.59 |    18.59 |
|        5000 |   82.9 ms |             60,338 |    44.41 |    72.42 |    79.48 |      80.80 |    80.91 |
|       10000 |  163.9 ms |             61,026 |    83.00 |   142.85 |   157.38 |     159.99 |   160.27 |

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
  • Raw Worker IPC Round-Trip      : 0.0256 ms/op
  • End-to-End Runtime Task Cost    : 0.0322 ms/op
  • Scheduler + Graph Overhead     : 0.0066 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               13,728 |       0.34 |       0.37 |       0.37 |       0.37 |
|         100 |     0.5 ms |              221,973 |       0.20 |       0.35 |       0.37 |       0.37 |
|         500 |     1.5 ms |              337,035 |       0.71 |       1.17 |       1.28 |       1.30 |
|        1000 |     3.1 ms |              318,113 |       1.38 |       1.79 |       1.86 |       1.90 |
|        5000 |    17.2 ms |              290,387 |       9.48 |      12.42 |      12.75 |      12.80 |
|       10000 |    33.2 ms |              300,831 |      14.83 |      25.20 |      25.44 |      25.46 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.13 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 65.21 MB
  • V8/JSC Heap Used             : 8.08 MB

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
| 1 CPU + 1 IO  |       2 |   46.5 ms |            215,231 |    25.89 |    34.66 |    34.71 |    34.73 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   29.6 ms |            337,894 |    17.31 |    21.23 |    21.40 |    21.41 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   31.7 ms |            315,481 |    15.58 |    23.27 |    24.38 |    24.63 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   24.9 ms |            401,635 |    12.74 |    17.06 |    18.03 |    18.21 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 61.7 ms
  • Peak Throughput Rate       : 405,423 ops/sec
  • Latency Distribution       : p50: 30.58ms | p90: 43.86ms | p99: 44.56ms | p99.9: 44.72ms | Max: 44.73ms
  • Memory (RSS)               : Baseline: 96.6 MB | Peak: 104.3 MB | Cooldown: 72.6 MB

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
|        1000 |    8.3 ms |            119,803 |     4.82 |     6.10 |     7.17 |       7.29 |     7.29 |
|        5000 |   18.0 ms |            277,430 |     8.88 |    10.42 |    10.58 |      10.59 |    10.59 |
|       10000 |   36.8 ms |            272,074 |    17.24 |    24.22 |    24.41 |      24.45 |    24.46 |
|       25000 |   52.8 ms |            473,576 |    21.76 |    36.45 |    37.33 |      37.48 |    37.49 |
|       50000 |   90.1 ms |            554,735 |    43.14 |    60.71 |    66.12 |      66.18 |    66.18 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.9 ms |            145,055 |     2.78 |     4.02 |     4.72 |       4.79 |     4.79 |
|        5000 |   17.4 ms |            287,356 |     7.48 |    10.50 |    11.73 |      11.74 |    11.74 |
|       10000 |   32.7 ms |            305,431 |    15.58 |    24.36 |    25.61 |      25.87 |    25.89 |
|       25000 |   92.1 ms |            271,335 |    48.00 |    74.48 |    77.37 |      77.56 |    77.57 |
|       50000 |  163.3 ms |            306,126 |    81.54 |   120.74 |   129.48 |     129.87 |   129.88 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   19.6 ms |             51,059 |    11.25 |    17.04 |    18.38 |      18.59 |    18.59 |
|        5000 |   82.9 ms |             60,338 |    44.41 |    72.42 |    79.48 |      80.80 |    80.91 |
|       10000 |  163.9 ms |             61,026 |    83.00 |   142.85 |   157.38 |     159.99 |   160.27 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 170.3 MB
  • Settled Cooldown RSS   : 134.1 MB (Clean GC release)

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
| Yatta     |      83,816 |     1.00x |    15% | 1.34ms | 2.03ms | 2.28ms |
| Raw Bun   |     103,808 |     1.24x |    38% | 1.10ms | 1.30ms | 1.98ms |
| Hono      |      88,786 |     1.06x |    31% | 1.28ms | 1.63ms | 2.39ms |
| Elysia    |      97,711 |     1.17x |    29% | 1.14ms | 1.62ms | 2.17ms |
| Express   |      42,034 |     0.50x |     3% | 2.47ms | 3.96ms | 5.02ms |
| Fastify   |      56,533 |     0.67x |     6% | 1.93ms | 3.10ms | 3.75ms |
| Koa       |      44,250 |     0.53x |     6% | 2.38ms | 3.84ms | 4.71ms |

  Yatta vs Raw Bun gap (24%) is inside run-to-run spread (Yatta 15%, Raw 38%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 38%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
