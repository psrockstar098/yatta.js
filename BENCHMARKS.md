# Yatta Benchmarks

> Last run: `2026-12-28T13:31:11Z` · commit [`4921e89`](https://github.com/psrockstar098/yatta.js/commit/4921e89923f590b67e41fdd13a0919bbf4384be0) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 61.8 ms
  • End-to-End Runtime Task Cost    : 0.0282 ms/op
  • Peak RSS Memory        : 134.4 MB
  • RSS Heap Memory             : 69.28 MB
  • Raw Worker IPC Round-Trip      : 0.0137 ms/op
  • Scheduler + Graph Overhead     : 0.0145 ms/op
  • Settled Cooldown RSS   : 99.0 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.45 MB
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
| Yatta     |      79,407 |     1.00x |     7% | 1.34ms | 2.23ms | 2.66ms |
| Raw Bun   |     101,635 |     1.28x |    32% | 1.09ms | 1.49ms | 2.09ms |
| Hono      |      87,450 |     1.10x |    30% | 1.27ms | 1.76ms | 2.34ms |
| Elysia    |      97,596 |     1.23x |    24% | 1.14ms | 1.49ms | 2.18ms |
| Express   |      41,288 |     0.52x |     7% | 2.50ms | 4.28ms | 5.14ms |
| Fastify   |      53,858 |     0.68x |     6% | 1.93ms | 3.34ms | 4.28ms |
| Koa       |      41,962 |     0.53x |    10% | 2.42ms | 4.07ms | 5.51ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               13,158 |       0.34 |       0.35 |       0.35 |       0.35 |
|         100 |     0.9 ms |              111,728 |       0.21 |       0.43 |       0.46 |       0.46 |
|         500 |     1.5 ms |              331,526 |       0.73 |       1.24 |       1.31 |       1.35 |
|        1000 |     2.5 ms |              403,495 |       1.10 |       1.78 |       1.86 |       1.89 |
|        5000 |    16.4 ms |              305,116 |       9.68 |      11.55 |      11.59 |      11.60 |
|       10000 |    29.1 ms |              343,614 |      14.83 |      20.90 |      21.31 |      21.47 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   10.6 ms |             94,010 |     6.11 |     8.06 |     9.12 |       9.53 |     9.53 |
|        5000 |   17.5 ms |            286,449 |     9.39 |    10.83 |    11.25 |      11.27 |    11.27 |
|       10000 |   36.6 ms |            273,055 |    14.86 |    25.49 |    26.94 |      27.23 |    27.23 |
|       25000 |   55.8 ms |            447,746 |    28.20 |    38.93 |    41.05 |      41.14 |    41.14 |
|       50000 |   95.7 ms |            522,336 |    55.28 |    66.90 |    69.57 |      69.64 |    69.67 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.3 ms |            158,627 |     3.00 |     4.38 |     5.02 |       5.34 |     5.34 |
|        5000 |   17.9 ms |            279,879 |     8.80 |    11.93 |    12.21 |      12.23 |    12.23 |
|       10000 |   34.9 ms |            286,622 |    17.87 |    27.22 |    28.52 |      28.76 |    28.80 |
|       25000 |   93.9 ms |            266,211 |    46.50 |    76.16 |    80.69 |      81.11 |    81.16 |
|       50000 |  170.4 ms |            293,406 |    88.09 |   131.86 |   143.17 |     144.62 |   144.80 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   20.2 ms |             49,550 |    10.45 |    17.45 |    19.00 |      19.32 |    19.32 |
|        5000 |   85.8 ms |             58,288 |    47.14 |    75.64 |    81.97 |      82.74 |    82.84 |
|       10000 |  167.6 ms |             59,667 |    82.51 |   144.93 |   162.46 |     164.31 |   164.55 |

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
  • Raw Worker IPC Round-Trip      : 0.0137 ms/op
  • End-to-End Runtime Task Cost    : 0.0282 ms/op
  • Scheduler + Graph Overhead     : 0.0145 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               13,158 |       0.34 |       0.35 |       0.35 |       0.35 |
|         100 |     0.9 ms |              111,728 |       0.21 |       0.43 |       0.46 |       0.46 |
|         500 |     1.5 ms |              331,526 |       0.73 |       1.24 |       1.31 |       1.35 |
|        1000 |     2.5 ms |              403,495 |       1.10 |       1.78 |       1.86 |       1.89 |
|        5000 |    16.4 ms |              305,116 |       9.68 |      11.55 |      11.59 |      11.60 |
|       10000 |    29.1 ms |              343,614 |      14.83 |      20.90 |      21.31 |      21.47 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.13 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.28 MB
  • V8/JSC Heap Used             : 13.45 MB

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
| 1 CPU + 1 IO  |       2 |   40.9 ms |            244,249 |    20.40 |    29.99 |    30.99 |    31.24 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   26.8 ms |            372,642 |    15.02 |    19.33 |    19.37 |    19.39 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   31.4 ms |            318,964 |    13.67 |    24.30 |    25.35 |    25.50 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   22.6 ms |            443,063 |    11.19 |    16.83 |    17.64 |    17.71 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 61.8 ms
  • Peak Throughput Rate       : 404,757 ops/sec
  • Latency Distribution       : p50: 32.10ms | p90: 47.63ms | p99: 48.01ms | p99.9: 48.19ms | Max: 48.22ms
  • Memory (RSS)               : Baseline: 94.8 MB | Peak: 110.0 MB | Cooldown: 82.2 MB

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
|        1000 |   10.6 ms |             94,010 |     6.11 |     8.06 |     9.12 |       9.53 |     9.53 |
|        5000 |   17.5 ms |            286,449 |     9.39 |    10.83 |    11.25 |      11.27 |    11.27 |
|       10000 |   36.6 ms |            273,055 |    14.86 |    25.49 |    26.94 |      27.23 |    27.23 |
|       25000 |   55.8 ms |            447,746 |    28.20 |    38.93 |    41.05 |      41.14 |    41.14 |
|       50000 |   95.7 ms |            522,336 |    55.28 |    66.90 |    69.57 |      69.64 |    69.67 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.3 ms |            158,627 |     3.00 |     4.38 |     5.02 |       5.34 |     5.34 |
|        5000 |   17.9 ms |            279,879 |     8.80 |    11.93 |    12.21 |      12.23 |    12.23 |
|       10000 |   34.9 ms |            286,622 |    17.87 |    27.22 |    28.52 |      28.76 |    28.80 |
|       25000 |   93.9 ms |            266,211 |    46.50 |    76.16 |    80.69 |      81.11 |    81.16 |
|       50000 |  170.4 ms |            293,406 |    88.09 |   131.86 |   143.17 |     144.62 |   144.80 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   20.2 ms |             49,550 |    10.45 |    17.45 |    19.00 |      19.32 |    19.32 |
|        5000 |   85.8 ms |             58,288 |    47.14 |    75.64 |    81.97 |      82.74 |    82.84 |
|       10000 |  167.6 ms |             59,667 |    82.51 |   144.93 |   162.46 |     164.31 |   164.55 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 134.4 MB
  • Settled Cooldown RSS   : 99.0 MB (Clean GC release)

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
| Yatta     |      79,407 |     1.00x |     7% | 1.34ms | 2.23ms | 2.66ms |
| Raw Bun   |     101,635 |     1.28x |    32% | 1.09ms | 1.49ms | 2.09ms |
| Hono      |      87,450 |     1.10x |    30% | 1.27ms | 1.76ms | 2.34ms |
| Elysia    |      97,596 |     1.23x |    24% | 1.14ms | 1.49ms | 2.18ms |
| Express   |      41,288 |     0.52x |     7% | 2.50ms | 4.28ms | 5.14ms |
| Fastify   |      53,858 |     0.68x |     6% | 1.93ms | 3.34ms | 4.28ms |
| Koa       |      41,962 |     0.53x |    10% | 2.42ms | 4.07ms | 5.51ms |

  Yatta vs Raw Bun gap (28%) is inside run-to-run spread (Yatta 7%, Raw 32%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 32%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
