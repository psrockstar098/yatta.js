# Yatta Benchmarks

> Last run: `2026-12-29T16:48:58Z` · commit [`e7cd7bb`](https://github.com/psrockstar098/yatta.js/commit/e7cd7bbf36b16a1afb4c046369adc2564f619c65) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 59.0 ms
  • End-to-End Runtime Task Cost    : 0.0322 ms/op
  • Peak RSS Memory        : 84.9 MB
  • RSS Heap Memory             : 74.58 MB
  • Raw Worker IPC Round-Trip      : 0.0280 ms/op
  • Scheduler + Graph Overhead     : 0.0042 ms/op
  • Settled Cooldown RSS   : 67.1 MB (Clean GC release)
  • V8/JSC Heap Used             : 5.08 MB
  • Worker Fleet Event Loop Lag : 10.17 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      68,899 |     1.00x |    13% | 1.38ms | 2.47ms | 3.03ms |
| Yatta Native |      86,584 |     1.26x |    16% | 1.14ms | 1.43ms | 2.16ms |
| Yatta Native Fast |      64,990 |     0.94x |     7% | 1.35ms | 2.76ms | 2.89ms |
| Yatta Native Auto |      64,317 |     0.93x |    22% | 1.29ms | 2.87ms | 3.99ms |
| Raw Bun   |      68,383 |     0.99x |    14% | 1.28ms | 2.75ms | 3.36ms |
| Hono      |      70,988 |     1.03x |    10% | 1.35ms | 2.39ms | 2.95ms |
| Elysia    |      68,457 |     0.99x |    93% | 1.27ms | 2.70ms | 2.82ms |
| Express   |      37,791 |     0.55x |    17% | 2.67ms | 4.11ms | 5.88ms |
| Fastify   |      49,510 |     0.72x |    22% | 2.00ms | 3.24ms | 4.28ms |
| Koa       |      39,752 |     0.58x |    26% | 2.16ms | 4.28ms | 5.43ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     1.5 ms |                6,724 |       0.93 |       1.48 |       1.48 |       1.48 |
|         100 |     3.2 ms |               30,790 |       0.59 |       3.10 |       3.24 |       3.24 |
|         500 |     3.3 ms |              152,455 |       1.49 |       3.23 |       3.27 |       3.28 |
|        1000 |     4.9 ms |              202,504 |       3.83 |       4.89 |       4.93 |       4.94 |
|        5000 |    29.4 ms |              169,922 |      17.38 |      29.06 |      29.34 |      29.42 |
|       10000 |    37.9 ms |              263,595 |      21.51 |      37.22 |      37.80 |      37.93 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.5 ms |            285,874 |     3.08 |     3.44 |     3.49 |       3.49 |     3.49 |
|        5000 |   14.3 ms |            349,280 |    10.04 |    13.72 |    14.26 |      14.30 |    14.31 |
|       10000 |   27.1 ms |            369,176 |    17.61 |    26.24 |    27.03 |      27.08 |    27.08 |
|       25000 |   62.2 ms |            401,963 |    41.89 |    59.06 |    61.67 |      62.09 |    62.19 |
|       50000 |  127.7 ms |            391,533 |    81.28 |   120.16 |   127.35 |     127.67 |   127.70 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.0 ms |            201,918 |     3.98 |     4.76 |     4.93 |       4.95 |     4.95 |
|        5000 |   17.6 ms |            284,861 |    12.39 |    16.87 |    17.48 |      17.54 |    17.55 |
|       10000 |   37.3 ms |            268,073 |    24.28 |    36.02 |    37.21 |      37.29 |    37.30 |
|       25000 |   91.2 ms |            274,034 |    51.21 |    85.67 |    90.94 |      91.20 |    91.22 |
|       50000 |  196.0 ms |            255,142 |   111.71 |   181.24 |   195.40 |     195.92 |   195.96 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   33.9 ms |             29,527 |    17.43 |    30.56 |    33.55 |      33.86 |    33.86 |
|        5000 |  165.3 ms |             30,250 |    81.36 |   150.25 |   163.80 |     165.17 |   165.28 |
|       10000 |  300.6 ms |             33,263 |   140.99 |   261.19 |   297.65 |     300.36 |   300.61 |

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
  • Raw Worker IPC Round-Trip      : 0.0280 ms/op
  • End-to-End Runtime Task Cost    : 0.0322 ms/op
  • Scheduler + Graph Overhead     : 0.0042 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     1.5 ms |                6,724 |       0.93 |       1.48 |       1.48 |       1.48 |
|         100 |     3.2 ms |               30,790 |       0.59 |       3.10 |       3.24 |       3.24 |
|         500 |     3.3 ms |              152,455 |       1.49 |       3.23 |       3.27 |       3.28 |
|        1000 |     4.9 ms |              202,504 |       3.83 |       4.89 |       4.93 |       4.94 |
|        5000 |    29.4 ms |              169,922 |      17.38 |      29.06 |      29.34 |      29.42 |
|       10000 |    37.9 ms |              263,595 |      21.51 |      37.22 |      37.80 |      37.93 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.17 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 74.58 MB
  • V8/JSC Heap Used             : 5.08 MB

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

[1] Hardware Topology Matrix Sweep (10,000 tasks, 4 cores, 1 discarded warmup round + 3 rotated rounds, true median):
| Configuration | Threads | Duration  | Throughput (ops/s) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) |
|:--------------|:-------:|:---------:|:------------------:|:--------:|:--------:|:--------:|:--------:|
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  warmup 1+1: 342,098 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  warmup 1+2: 391,520 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  warmup 2+1: 377,476 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  warmup 2+2: 466,688 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 1 1+2: 454,094 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 1 2+1: 511,202 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 1 2+2: 473,397 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 1 1+1: 525,031 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 2 2+1: 447,745 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 2 2+2: 461,297 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 2 1+1: 490,167 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 2 1+2: 383,802 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 3 2+2: 442,540 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 3 1+1: 538,041 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 3 1+2: 530,287 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 3 2+1: 503,420 ops/s
| 1 CPU + 1 IO  |       2 |   19.0 ms |            525,031 |    11.79 |    18.33 |    18.89 |    19.04 |
| 1 CPU + 2 IO  |       3 |   22.0 ms |            454,094 |    12.43 |    21.73 |    21.96 |    22.02 |
| 2 CPU + 1 IO  |       3 |   19.9 ms |            503,420 |    12.61 |    19.05 |    19.71 |    19.86 |
| 2 CPU + 2 IO  |       4 |   21.7 ms |            461,297 |    12.12 |    21.40 |    21.63 |    21.68 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 3 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 59.0 ms
  • Peak Throughput Rate       : 423,490 ops/sec
  • Latency Distribution       : p50: 37.28ms | p90: 58.07ms | p99: 58.88ms | p99.9: 59.00ms | Max: 59.02ms
  • Memory (RSS)               : Baseline: 74.7 MB | Peak: 102.4 MB | Cooldown: 73.4 MB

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
|        1000 |    3.5 ms |            285,874 |     3.08 |     3.44 |     3.49 |       3.49 |     3.49 |
|        5000 |   14.3 ms |            349,280 |    10.04 |    13.72 |    14.26 |      14.30 |    14.31 |
|       10000 |   27.1 ms |            369,176 |    17.61 |    26.24 |    27.03 |      27.08 |    27.08 |
|       25000 |   62.2 ms |            401,963 |    41.89 |    59.06 |    61.67 |      62.09 |    62.19 |
|       50000 |  127.7 ms |            391,533 |    81.28 |   120.16 |   127.35 |     127.67 |   127.70 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.0 ms |            201,918 |     3.98 |     4.76 |     4.93 |       4.95 |     4.95 |
|        5000 |   17.6 ms |            284,861 |    12.39 |    16.87 |    17.48 |      17.54 |    17.55 |
|       10000 |   37.3 ms |            268,073 |    24.28 |    36.02 |    37.21 |      37.29 |    37.30 |
|       25000 |   91.2 ms |            274,034 |    51.21 |    85.67 |    90.94 |      91.20 |    91.22 |
|       50000 |  196.0 ms |            255,142 |   111.71 |   181.24 |   195.40 |     195.92 |   195.96 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   33.9 ms |             29,527 |    17.43 |    30.56 |    33.55 |      33.86 |    33.86 |
|        5000 |  165.3 ms |             30,250 |    81.36 |   150.25 |   163.80 |     165.17 |   165.28 |
|       10000 |  300.6 ms |             33,263 |   140.99 |   261.19 |   297.65 |     300.36 |   300.61 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 84.9 MB
  • Settled Cooldown RSS   : 67.1 MB (Clean GC release)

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
Method: one process per framework + separate client process, 5 repetitions each, median reported.
All frameworks run under Bun; Express/Fastify/Koa via Bun's Node-compat HTTP server, not Node.
Bare single-route dispatch only — no auth/db/middleware. Client shares the runner.

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      68,899 |     1.00x |    13% | 1.38ms | 2.47ms | 3.03ms |
| Yatta Native |      86,584 |     1.26x |    16% | 1.14ms | 1.43ms | 2.16ms |
| Yatta Native Fast |      64,990 |     0.94x |     7% | 1.35ms | 2.76ms | 2.89ms |
| Yatta Native Auto |      64,317 |     0.93x |    22% | 1.29ms | 2.87ms | 3.99ms |
| Raw Bun   |      68,383 |     0.99x |    14% | 1.28ms | 2.75ms | 3.36ms |
| Hono      |      70,988 |     1.03x |    10% | 1.35ms | 2.39ms | 2.95ms |
| Elysia    |      68,457 |     0.99x |    93% | 1.27ms | 2.70ms | 2.82ms |
| Express   |      37,791 |     0.55x |    17% | 2.67ms | 4.11ms | 5.88ms |
| Fastify   |      49,510 |     0.72x |    22% | 2.00ms | 3.24ms | 4.28ms |
| Koa       |      39,752 |     0.58x |    26% | 2.16ms | 4.28ms | 5.43ms |

  Yatta vs Raw Bun gap (1%) is inside run-to-run spread (Yatta 13%, Raw 14%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 93%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
