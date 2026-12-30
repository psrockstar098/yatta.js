# Yatta Benchmarks

> Last run: `2026-12-30T00:00:36Z` · commit [`3d5b54f`](https://github.com/psrockstar098/yatta.js/commit/3d5b54f46546d9a085e3b1dece1520a73fb6eab9) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 39.8 ms
  • End-to-End Runtime Task Cost    : 0.0325 ms/op
  • Peak RSS Memory        : 91.8 MB
  • RSS Heap Memory             : 74.15 MB
  • Raw Worker IPC Round-Trip      : 0.0252 ms/op
  • Scheduler + Graph Overhead     : 0.0073 ms/op
  • Settled Cooldown RSS   : 64.5 MB (Clean GC release)
  • V8/JSC Heap Used             : 4.56 MB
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
| Yatta     |      91,953 |     1.00x |    23% | 0.97ms | 2.01ms | 2.08ms |
| Yatta Native |      89,950 |     0.98x |     7% | 1.05ms | 1.49ms | 2.47ms |
| Raw Bun   |      83,176 |     0.90x |    23% | 1.05ms | 2.15ms | 2.30ms |
| Hono      |      93,945 |     1.02x |    33% | 0.97ms | 2.04ms | 2.28ms |
| Elysia    |      96,986 |     1.05x |    36% | 0.93ms | 1.99ms | 2.09ms |
| Express   |      71,679 |     0.78x |    26% | 1.31ms | 2.28ms | 3.10ms |
| Fastify   |      94,289 |     1.03x |    17% | 1.03ms | 1.86ms | 2.74ms |
| Koa       |      74,029 |     0.81x |    17% | 1.28ms | 2.19ms | 2.62ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               13,929 |       0.68 |       0.71 |       0.71 |       0.71 |
|         100 |     0.5 ms |              216,884 |       0.37 |       0.45 |       0.46 |       0.46 |
|         500 |     1.0 ms |              476,639 |       0.91 |       1.04 |       1.05 |       1.05 |
|        1000 |     2.6 ms |              383,090 |       2.40 |       2.59 |       2.61 |       2.61 |
|        5000 |    11.9 ms |              421,354 |       8.48 |      11.39 |      11.80 |      11.87 |
|       10000 |    15.6 ms |              640,765 |      10.15 |      15.44 |      15.58 |      15.60 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.0 ms |            253,098 |     3.44 |     3.61 |     3.64 |       3.95 |     3.95 |
|        5000 |    9.1 ms |            548,906 |     6.55 |     8.80 |     9.09 |       9.10 |     9.11 |
|       10000 |   22.3 ms |            448,187 |    18.12 |    21.32 |    22.27 |      22.31 |    22.31 |
|       25000 |   37.3 ms |            670,745 |    25.22 |    35.43 |    37.18 |      37.26 |    37.27 |
|       50000 |   70.5 ms |            709,424 |    47.16 |    66.91 |    70.31 |      70.46 |    70.48 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.1 ms |            317,917 |     2.77 |     3.09 |     3.14 |       3.14 |     3.14 |
|        5000 |   10.9 ms |            460,566 |     7.47 |    10.46 |    10.83 |      10.85 |    10.85 |
|       10000 |   23.7 ms |            422,756 |    15.24 |    22.86 |    23.58 |      23.65 |    23.65 |
|       25000 |   63.0 ms |            396,875 |    37.45 |    59.20 |    62.83 |      62.97 |    62.99 |
|       50000 |  130.1 ms |            384,230 |    75.21 |   120.92 |   129.79 |     130.10 |   130.12 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   24.0 ms |             41,582 |    13.30 |    21.95 |    23.86 |      24.04 |    24.04 |
|        5000 |  117.1 ms |             42,689 |    58.38 |   100.56 |   116.07 |     117.04 |   117.12 |
|       10000 |  295.2 ms |             33,870 |   177.26 |   273.42 |   293.15 |     295.04 |   295.23 |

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
  • Raw Worker IPC Round-Trip      : 0.0252 ms/op
  • End-to-End Runtime Task Cost    : 0.0325 ms/op
  • Scheduler + Graph Overhead     : 0.0073 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               13,929 |       0.68 |       0.71 |       0.71 |       0.71 |
|         100 |     0.5 ms |              216,884 |       0.37 |       0.45 |       0.46 |       0.46 |
|         500 |     1.0 ms |              476,639 |       0.91 |       1.04 |       1.05 |       1.05 |
|        1000 |     2.6 ms |              383,090 |       2.40 |       2.59 |       2.61 |       2.61 |
|        5000 |    11.9 ms |              421,354 |       8.48 |      11.39 |      11.80 |      11.87 |
|       10000 |    15.6 ms |              640,765 |      10.15 |      15.44 |      15.58 |      15.60 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 74.15 MB
  • V8/JSC Heap Used             : 4.56 MB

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
  warmup 1+1: 393,888 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  warmup 1+2: 605,086 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  warmup 2+1: 660,551 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  warmup 2+2: 761,265 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 1 1+2: 774,658 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 1 2+1: 814,167 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 1 2+2: 784,278 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 1 1+1: 804,478 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 2 2+1: 787,266 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 2 2+2: 743,984 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 2 1+1: 725,861 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 2 1+2: 791,066 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 3 2+2: 759,585 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 3 1+1: 806,117 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 3 1+2: 731,081 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 3 2+1: 666,330 ops/s
| 1 CPU + 1 IO  |       2 |   12.4 ms |            804,478 |     7.25 |    12.26 |    12.39 |    12.43 |
| 1 CPU + 2 IO  |       3 |   12.9 ms |            774,658 |     7.37 |    12.71 |    12.88 |    12.91 |
| 2 CPU + 1 IO  |       3 |   12.7 ms |            787,266 |     8.37 |    12.51 |    12.66 |    12.70 |
| 2 CPU + 2 IO  |       4 |   13.2 ms |            759,585 |     8.35 |    12.82 |    13.09 |    13.16 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 3 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 39.8 ms
  • Peak Throughput Rate       : 628,442 ops/sec
  • Latency Distribution       : p50: 25.62ms | p90: 39.13ms | p99: 39.66ms | p99.9: 39.77ms | Max: 39.78ms
  • Memory (RSS)               : Baseline: 74.8 MB | Peak: 101.2 MB | Cooldown: 67.4 MB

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
|        1000 |    4.0 ms |            253,098 |     3.44 |     3.61 |     3.64 |       3.95 |     3.95 |
|        5000 |    9.1 ms |            548,906 |     6.55 |     8.80 |     9.09 |       9.10 |     9.11 |
|       10000 |   22.3 ms |            448,187 |    18.12 |    21.32 |    22.27 |      22.31 |    22.31 |
|       25000 |   37.3 ms |            670,745 |    25.22 |    35.43 |    37.18 |      37.26 |    37.27 |
|       50000 |   70.5 ms |            709,424 |    47.16 |    66.91 |    70.31 |      70.46 |    70.48 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.1 ms |            317,917 |     2.77 |     3.09 |     3.14 |       3.14 |     3.14 |
|        5000 |   10.9 ms |            460,566 |     7.47 |    10.46 |    10.83 |      10.85 |    10.85 |
|       10000 |   23.7 ms |            422,756 |    15.24 |    22.86 |    23.58 |      23.65 |    23.65 |
|       25000 |   63.0 ms |            396,875 |    37.45 |    59.20 |    62.83 |      62.97 |    62.99 |
|       50000 |  130.1 ms |            384,230 |    75.21 |   120.92 |   129.79 |     130.10 |   130.12 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   24.0 ms |             41,582 |    13.30 |    21.95 |    23.86 |      24.04 |    24.04 |
|        5000 |  117.1 ms |             42,689 |    58.38 |   100.56 |   116.07 |     117.04 |   117.12 |
|       10000 |  295.2 ms |             33,870 |   177.26 |   273.42 |   293.15 |     295.04 |   295.23 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 91.8 MB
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
| Yatta     |      91,953 |     1.00x |    23% | 0.97ms | 2.01ms | 2.08ms |
| Yatta Native |      89,950 |     0.98x |     7% | 1.05ms | 1.49ms | 2.47ms |
| Raw Bun   |      83,176 |     0.90x |    23% | 1.05ms | 2.15ms | 2.30ms |
| Hono      |      93,945 |     1.02x |    33% | 0.97ms | 2.04ms | 2.28ms |
| Elysia    |      96,986 |     1.05x |    36% | 0.93ms | 1.99ms | 2.09ms |
| Express   |      71,679 |     0.78x |    26% | 1.31ms | 2.28ms | 3.10ms |
| Fastify   |      94,289 |     1.03x |    17% | 1.03ms | 1.86ms | 2.74ms |
| Koa       |      74,029 |     0.81x |    17% | 1.28ms | 2.19ms | 2.62ms |

  Yatta vs Raw Bun gap (10%) is inside run-to-run spread (Yatta 23%, Raw 23%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 36%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
