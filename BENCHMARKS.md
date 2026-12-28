# Yatta Benchmarks

> Last run: `2026-12-28T01:39:14Z` · commit [`f5a19d7`](https://github.com/psrockstar098/yatta.js/commit/f5a19d72e8fef5ecb6a6f46d11ca76e7986f2839) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 46.6 ms
  • End-to-End Runtime Task Cost    : 0.0096 ms/op
  • Peak RSS Memory        : 166.7 MB
  • RSS Heap Memory             : 69.95 MB
  • Raw Worker IPC Round-Trip      : 0.0103 ms/op
  • Scheduler + Graph Overhead     : -0.0007 ms/op
  • Settled Cooldown RSS   : 122.3 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.48 MB
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)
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
| Yatta     |     119,972 |     1.00x |     4% | 0.92ms | 1.31ms | 1.62ms |
| Raw Bun   |     139,935 |     1.17x |    32% | 0.78ms | 1.09ms | 1.43ms |
| Hono      |     126,899 |     1.06x |    30% | 0.87ms | 1.12ms | 1.58ms |
| Elysia    |     133,969 |     1.12x |    17% | 0.81ms | 1.16ms | 1.53ms |
| Express   |      69,066 |     0.58x |     6% | 1.53ms | 2.42ms | 3.33ms |
| Fastify   |      90,509 |     0.75x |     3% | 1.19ms | 1.92ms | 2.59ms |
| Koa       |      70,101 |     0.58x |     9% | 1.48ms | 2.36ms | 2.85ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               17,901 |       0.27 |       0.28 |       0.28 |       0.28 |
|         100 |     0.7 ms |              149,141 |       0.14 |       0.29 |       0.41 |       0.41 |
|         500 |     1.1 ms |              449,304 |       0.45 |       0.53 |       0.58 |       0.62 |
|        1000 |     2.1 ms |              482,689 |       1.02 |       1.64 |       1.71 |       1.74 |
|        5000 |    11.9 ms |              421,506 |       6.65 |       8.11 |       8.27 |       8.30 |
|       10000 |    19.5 ms |              514,020 |      10.50 |      13.87 |      13.92 |      13.99 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.6 ms |            215,634 |     1.96 |     2.62 |     3.63 |       3.88 |     3.88 |
|        5000 |   18.4 ms |            272,114 |     7.87 |    10.19 |    11.09 |      11.17 |    11.21 |
|       10000 |   25.7 ms |            389,361 |    11.82 |    15.37 |    16.34 |      16.47 |    16.47 |
|       25000 |   46.0 ms |            543,300 |    21.13 |    31.82 |    34.19 |      34.36 |    34.38 |
|       50000 |   80.6 ms |            620,556 |    38.56 |    57.73 |    61.18 |      61.29 |    61.30 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.9 ms |            202,703 |     2.21 |     2.64 |     2.81 |       2.91 |     2.91 |
|        5000 |   15.0 ms |            332,250 |     8.15 |    11.16 |    11.49 |      11.51 |    11.51 |
|       10000 |   28.7 ms |            347,837 |    15.21 |    22.01 |    22.54 |      22.55 |    22.55 |
|       25000 |   73.4 ms |            340,682 |    35.60 |    56.28 |    59.77 |      59.94 |    59.95 |
|       50000 |  138.0 ms |            362,266 |    66.30 |   107.53 |   116.96 |     117.08 |   117.09 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.9 ms |            101,364 |     5.73 |     8.21 |     8.95 |       9.09 |     9.09 |
|        5000 |   41.4 ms |            120,630 |    22.33 |    34.41 |    37.36 |      37.58 |    37.62 |
|       10000 |   74.5 ms |            134,282 |    34.24 |    60.43 |    70.08 |      71.22 |    71.33 |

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
  • Raw Worker IPC Round-Trip      : 0.0103 ms/op
  • End-to-End Runtime Task Cost    : 0.0096 ms/op
  • Scheduler + Graph Overhead     : -0.0007 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               17,901 |       0.27 |       0.28 |       0.28 |       0.28 |
|         100 |     0.7 ms |              149,141 |       0.14 |       0.29 |       0.41 |       0.41 |
|         500 |     1.1 ms |              449,304 |       0.45 |       0.53 |       0.58 |       0.62 |
|        1000 |     2.1 ms |              482,689 |       1.02 |       1.64 |       1.71 |       1.74 |
|        5000 |    11.9 ms |              421,506 |       6.65 |       8.11 |       8.27 |       8.30 |
|       10000 |    19.5 ms |              514,020 |      10.50 |      13.87 |      13.92 |      13.99 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.95 MB
  • V8/JSC Heap Used             : 13.48 MB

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
| 1 CPU + 1 IO  |       2 |   34.7 ms |            288,510 |    19.55 |    26.67 |    26.76 |    26.91 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   22.0 ms |            454,282 |    13.44 |    16.17 |    16.34 |    16.35 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   19.6 ms |            509,052 |    10.35 |    14.24 |    14.74 |    14.87 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   17.4 ms |            576,216 |     8.90 |    12.06 |    12.26 |    12.41 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 46.6 ms
  • Peak Throughput Rate       : 536,696 ops/sec
  • Latency Distribution       : p50: 22.66ms | p90: 32.26ms | p99: 32.77ms | p99.9: 32.78ms | Max: 32.78ms
  • Memory (RSS)               : Baseline: 98.1 MB | Peak: 111.0 MB | Cooldown: 82.8 MB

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
|        1000 |    4.6 ms |            215,634 |     1.96 |     2.62 |     3.63 |       3.88 |     3.88 |
|        5000 |   18.4 ms |            272,114 |     7.87 |    10.19 |    11.09 |      11.17 |    11.21 |
|       10000 |   25.7 ms |            389,361 |    11.82 |    15.37 |    16.34 |      16.47 |    16.47 |
|       25000 |   46.0 ms |            543,300 |    21.13 |    31.82 |    34.19 |      34.36 |    34.38 |
|       50000 |   80.6 ms |            620,556 |    38.56 |    57.73 |    61.18 |      61.29 |    61.30 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.9 ms |            202,703 |     2.21 |     2.64 |     2.81 |       2.91 |     2.91 |
|        5000 |   15.0 ms |            332,250 |     8.15 |    11.16 |    11.49 |      11.51 |    11.51 |
|       10000 |   28.7 ms |            347,837 |    15.21 |    22.01 |    22.54 |      22.55 |    22.55 |
|       25000 |   73.4 ms |            340,682 |    35.60 |    56.28 |    59.77 |      59.94 |    59.95 |
|       50000 |  138.0 ms |            362,266 |    66.30 |   107.53 |   116.96 |     117.08 |   117.09 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.9 ms |            101,364 |     5.73 |     8.21 |     8.95 |       9.09 |     9.09 |
|        5000 |   41.4 ms |            120,630 |    22.33 |    34.41 |    37.36 |      37.58 |    37.62 |
|       10000 |   74.5 ms |            134,282 |    34.24 |    60.43 |    70.08 |      71.22 |    71.33 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 166.7 MB
  • Settled Cooldown RSS   : 122.3 MB (Clean GC release)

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
| Yatta     |     119,972 |     1.00x |     4% | 0.92ms | 1.31ms | 1.62ms |
| Raw Bun   |     139,935 |     1.17x |    32% | 0.78ms | 1.09ms | 1.43ms |
| Hono      |     126,899 |     1.06x |    30% | 0.87ms | 1.12ms | 1.58ms |
| Elysia    |     133,969 |     1.12x |    17% | 0.81ms | 1.16ms | 1.53ms |
| Express   |      69,066 |     0.58x |     6% | 1.53ms | 2.42ms | 3.33ms |
| Fastify   |      90,509 |     0.75x |     3% | 1.19ms | 1.92ms | 2.59ms |
| Koa       |      70,101 |     0.58x |     9% | 1.48ms | 2.36ms | 2.85ms |

  Yatta vs Raw Bun gap (17%) is inside run-to-run spread (Yatta 4%, Raw 32%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 32%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
