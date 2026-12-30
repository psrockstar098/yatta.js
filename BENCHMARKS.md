# Yatta Benchmarks

> Last run: `2026-12-30T00:07:53Z` · commit [`5d9a2fc`](https://github.com/psrockstar098/yatta.js/commit/5d9a2fca954aa7c95abf872354278ba3990ca3f3) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 45.6 ms
  • End-to-End Runtime Task Cost    : 0.0200 ms/op
  • Peak RSS Memory        : 88.3 MB
  • RSS Heap Memory             : 74.76 MB
  • Raw Worker IPC Round-Trip      : 0.0175 ms/op
  • Scheduler + Graph Overhead     : 0.0025 ms/op
  • Settled Cooldown RSS   : 64.5 MB (Clean GC release)
  • V8/JSC Heap Used             : 5.17 MB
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
| Yatta     |      49,839 |     1.00x |    10% | 1.71ms | 3.64ms | 3.88ms |
| Yatta Native |      67,497 |     1.35x |     8% | 1.47ms | 1.80ms | 2.18ms |
| Raw Bun   |      47,550 |     0.95x |    99% | 1.81ms | 3.70ms | 3.79ms |
| Hono      |      48,919 |     0.98x |    41% | 1.75ms | 3.66ms | 3.88ms |
| Elysia    |      49,515 |     0.99x |     8% | 1.73ms | 3.66ms | 3.84ms |
| Express   |      49,601 |     1.00x |    10% | 2.07ms | 3.07ms | 4.34ms |
| Fastify   |      55,901 |     1.12x |     6% | 1.66ms | 2.84ms | 3.68ms |
| Koa       |      51,093 |     1.03x |    14% | 1.88ms | 3.16ms | 4.04ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               13,186 |       0.68 |       0.76 |       0.76 |       0.76 |
|         100 |     0.8 ms |              130,510 |       0.64 |       0.67 |       0.76 |       0.76 |
|         500 |     1.3 ms |              379,427 |       1.15 |       1.31 |       1.32 |       1.32 |
|        1000 |     3.1 ms |              323,390 |       2.82 |       3.06 |       3.09 |       3.09 |
|        5000 |    12.9 ms |              386,457 |      10.07 |      12.82 |      12.92 |      12.94 |
|       10000 |    18.5 ms |              540,210 |      12.03 |      18.27 |      18.47 |      18.51 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    2.9 ms |            339,745 |     2.56 |     2.90 |     2.94 |       2.94 |     2.94 |
|        5000 |    8.8 ms |            570,298 |     6.18 |     8.41 |     8.73 |       8.76 |     8.76 |
|       10000 |   18.1 ms |            552,639 |    13.20 |    17.53 |    17.96 |      18.07 |    18.08 |
|       25000 |   41.4 ms |            603,534 |    27.22 |    39.21 |    41.26 |      41.40 |    41.42 |
|       50000 |  114.5 ms |            436,721 |    64.12 |   106.24 |   114.26 |     114.45 |   114.48 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.8 ms |            263,184 |     3.40 |     3.72 |     3.79 |       3.80 |     3.80 |
|        5000 |   16.1 ms |            311,522 |    11.72 |    15.61 |    16.01 |      16.04 |    16.05 |
|       10000 |   30.1 ms |            332,735 |    18.73 |    29.13 |    29.98 |      30.04 |    30.05 |
|       25000 |   81.0 ms |            308,639 |    44.64 |    76.10 |    80.78 |      80.98 |    81.00 |
|       50000 |  166.3 ms |            300,696 |    96.39 |   154.71 |   165.82 |     166.23 |   166.27 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   23.4 ms |             42,780 |    12.57 |    21.27 |    23.19 |      23.37 |    23.37 |
|        5000 |  109.7 ms |             45,599 |    54.23 |    97.61 |   108.46 |     109.54 |   109.64 |
|       10000 |  230.5 ms |             43,375 |   116.01 |   207.62 |   228.52 |     230.35 |   230.53 |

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
  • Raw Worker IPC Round-Trip      : 0.0175 ms/op
  • End-to-End Runtime Task Cost    : 0.0200 ms/op
  • Scheduler + Graph Overhead     : 0.0025 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               13,186 |       0.68 |       0.76 |       0.76 |       0.76 |
|         100 |     0.8 ms |              130,510 |       0.64 |       0.67 |       0.76 |       0.76 |
|         500 |     1.3 ms |              379,427 |       1.15 |       1.31 |       1.32 |       1.32 |
|        1000 |     3.1 ms |              323,390 |       2.82 |       3.06 |       3.09 |       3.09 |
|        5000 |    12.9 ms |              386,457 |      10.07 |      12.82 |      12.92 |      12.94 |
|       10000 |    18.5 ms |              540,210 |      12.03 |      18.27 |      18.47 |      18.51 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 74.76 MB
  • V8/JSC Heap Used             : 5.17 MB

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
  warmup 1+1: 418,018 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  warmup 1+2: 493,322 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  warmup 2+1: 664,084 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  warmup 2+2: 611,766 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 1 1+2: 591,265 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 1 2+1: 580,418 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 1 2+2: 563,811 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 1 1+1: 722,314 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 2 2+1: 712,788 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 2 2+2: 569,790 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 2 1+1: 654,408 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 2 1+2: 668,385 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 3 2+2: 581,206 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 3 1+1: 508,766 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 3 1+2: 598,322 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 3 2+1: 626,700 ops/s
| 1 CPU + 1 IO  |       2 |   15.3 ms |            654,408 |    10.30 |    15.05 |    15.21 |    15.28 |
| 1 CPU + 2 IO  |       3 |   16.7 ms |            598,322 |    10.01 |    16.50 |    16.67 |    16.71 |
| 2 CPU + 1 IO  |       3 |   16.0 ms |            626,700 |    10.57 |    15.60 |    15.79 |    15.95 |
| 2 CPU + 2 IO  |       4 |   17.6 ms |            569,790 |    10.07 |    17.27 |    17.51 |    17.55 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 3 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 45.6 ms
  • Peak Throughput Rate       : 547,863 ops/sec
  • Latency Distribution       : p50: 27.14ms | p90: 44.93ms | p99: 45.53ms | p99.9: 45.61ms | Max: 45.62ms
  • Memory (RSS)               : Baseline: 75.7 MB | Peak: 101.3 MB | Cooldown: 82.0 MB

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
|        1000 |    2.9 ms |            339,745 |     2.56 |     2.90 |     2.94 |       2.94 |     2.94 |
|        5000 |    8.8 ms |            570,298 |     6.18 |     8.41 |     8.73 |       8.76 |     8.76 |
|       10000 |   18.1 ms |            552,639 |    13.20 |    17.53 |    17.96 |      18.07 |    18.08 |
|       25000 |   41.4 ms |            603,534 |    27.22 |    39.21 |    41.26 |      41.40 |    41.42 |
|       50000 |  114.5 ms |            436,721 |    64.12 |   106.24 |   114.26 |     114.45 |   114.48 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.8 ms |            263,184 |     3.40 |     3.72 |     3.79 |       3.80 |     3.80 |
|        5000 |   16.1 ms |            311,522 |    11.72 |    15.61 |    16.01 |      16.04 |    16.05 |
|       10000 |   30.1 ms |            332,735 |    18.73 |    29.13 |    29.98 |      30.04 |    30.05 |
|       25000 |   81.0 ms |            308,639 |    44.64 |    76.10 |    80.78 |      80.98 |    81.00 |
|       50000 |  166.3 ms |            300,696 |    96.39 |   154.71 |   165.82 |     166.23 |   166.27 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   23.4 ms |             42,780 |    12.57 |    21.27 |    23.19 |      23.37 |    23.37 |
|        5000 |  109.7 ms |             45,599 |    54.23 |    97.61 |   108.46 |     109.54 |   109.64 |
|       10000 |  230.5 ms |             43,375 |   116.01 |   207.62 |   228.52 |     230.35 |   230.53 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 88.3 MB
  • Settled Cooldown RSS   : 64.5 MB (Clean GC release)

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
Bare single-route dispatch only — no auth/db/middleware. Two Yatta lanes only: Yatta (app API) and Yatta Native (merged best lane; plain dynamic handler here, same workload as the rest).

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      49,839 |     1.00x |    10% | 1.71ms | 3.64ms | 3.88ms |
| Yatta Native |      67,497 |     1.35x |     8% | 1.47ms | 1.80ms | 2.18ms |
| Raw Bun   |      47,550 |     0.95x |    99% | 1.81ms | 3.70ms | 3.79ms |
| Hono      |      48,919 |     0.98x |    41% | 1.75ms | 3.66ms | 3.88ms |
| Elysia    |      49,515 |     0.99x |     8% | 1.73ms | 3.66ms | 3.84ms |
| Express   |      49,601 |     1.00x |    10% | 2.07ms | 3.07ms | 4.34ms |
| Fastify   |      55,901 |     1.12x |     6% | 1.66ms | 2.84ms | 3.68ms |
| Koa       |      51,093 |     1.03x |    14% | 1.88ms | 3.16ms | 4.04ms |

  Yatta vs Raw Bun gap (5%) is inside run-to-run spread (Yatta 10%, Raw 99%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 99%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
