# Yatta Benchmarks

> Last run: `2026-12-29T15:55:25Z` · commit [`09ca350`](https://github.com/psrockstar098/yatta.js/commit/09ca350f35525ae6ad3c3c7628746cd1701bf0f7) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 61.9 ms
  • End-to-End Runtime Task Cost    : 0.0274 ms/op
  • Peak RSS Memory        : 80.4 MB
  • RSS Heap Memory             : 68.01 MB
  • Raw Worker IPC Round-Trip      : 0.0229 ms/op
  • Scheduler + Graph Overhead     : 0.0045 ms/op
  • Settled Cooldown RSS   : 59.9 MB (Clean GC release)
  • V8/JSC Heap Used             : 5.15 MB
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
| Yatta     |      62,334 |     1.00x |    32% | 1.72ms | 2.32ms | 3.22ms |
| Yatta Native |      21,228 |     0.34x |     7% | 4.86ms | 5.82ms | 6.57ms |
| Yatta Native Fast |      38,683 |     0.62x |     1% | 2.36ms | 4.48ms | 4.67ms |
| Raw Bun   |      63,107 |     1.01x |    22% | 1.52ms | 3.36ms | 3.55ms |
| Hono      |      62,759 |     1.01x |     3% | 1.76ms | 1.98ms | 2.54ms |
| Elysia    |      66,201 |     1.06x |     9% | 1.52ms | 2.45ms | 3.54ms |
| Express   |      30,898 |     0.50x |    11% | 3.26ms | 6.15ms | 6.96ms |
| Fastify   |      44,141 |     0.71x |     7% | 2.34ms | 3.59ms | 4.90ms |
| Koa       |      30,353 |     0.49x |     7% | 3.24ms | 6.11ms | 7.01ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               17,424 |       0.53 |       0.57 |       0.57 |       0.57 |
|         100 |     0.6 ms |              172,511 |       0.50 |       0.57 |       0.58 |       0.58 |
|         500 |     2.0 ms |              253,756 |       1.69 |       1.93 |       1.97 |       1.97 |
|        1000 |     4.2 ms |              240,948 |       3.82 |       4.12 |       4.14 |       4.15 |
|        5000 |    19.1 ms |              261,931 |      14.85 |      18.93 |      19.06 |      19.09 |
|       10000 |    30.2 ms |              330,634 |      18.86 |      29.83 |      30.18 |      30.24 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.1 ms |            241,676 |     3.82 |     4.08 |     4.13 |       4.14 |     4.14 |
|        5000 |   16.2 ms |            307,979 |    11.39 |    14.56 |    16.06 |      16.23 |    16.23 |
|       10000 |   27.7 ms |            361,173 |    20.90 |    26.70 |    27.42 |      27.65 |    27.68 |
|       25000 |   66.2 ms |            377,887 |    44.03 |    61.77 |    66.01 |      66.14 |    66.15 |
|       50000 |  149.4 ms |            334,607 |    87.69 |   141.46 |   149.12 |     149.40 |   149.42 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.0 ms |            165,303 |     5.51 |     5.94 |     6.04 |       6.05 |     6.05 |
|        5000 |   19.3 ms |            258,762 |    14.15 |    18.58 |    19.27 |      19.31 |    19.32 |
|       10000 |   37.3 ms |            268,299 |    24.37 |    35.92 |    37.04 |      37.21 |    37.27 |
|       25000 |  102.6 ms |            243,737 |    58.51 |    95.56 |   102.28 |     102.54 |   102.57 |
|       50000 |  202.1 ms |            247,373 |   115.21 |   186.31 |   201.51 |     202.07 |   202.12 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   29.7 ms |             33,706 |    15.63 |    27.05 |    29.43 |      29.67 |    29.67 |
|        5000 |  145.6 ms |             34,352 |    69.98 |   128.60 |   143.92 |     145.41 |   145.55 |
|       10000 |  287.8 ms |             34,751 |   156.05 |   260.29 |   285.19 |     287.53 |   287.75 |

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
  • Raw Worker IPC Round-Trip      : 0.0229 ms/op
  • End-to-End Runtime Task Cost    : 0.0274 ms/op
  • Scheduler + Graph Overhead     : 0.0045 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               17,424 |       0.53 |       0.57 |       0.57 |       0.57 |
|         100 |     0.6 ms |              172,511 |       0.50 |       0.57 |       0.58 |       0.58 |
|         500 |     2.0 ms |              253,756 |       1.69 |       1.93 |       1.97 |       1.97 |
|        1000 |     4.2 ms |              240,948 |       3.82 |       4.12 |       4.14 |       4.15 |
|        5000 |    19.1 ms |              261,931 |      14.85 |      18.93 |      19.06 |      19.09 |
|       10000 |    30.2 ms |              330,634 |      18.86 |      29.83 |      30.18 |      30.24 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 68.01 MB
  • V8/JSC Heap Used             : 5.15 MB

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

[1] Hardware Topology Matrix Sweep (10,000 tasks, 4 cores, 2 rounds rotated order, median):
| Configuration | Threads | Duration  | Throughput (ops/s) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) |
|:--------------|:-------:|:---------:|:------------------:|:--------:|:--------:|:--------:|:--------:|
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 1+1: 322,939 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 1+2: 413,055 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 2+1: 366,030 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 2+2: 450,158 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 2+2: 481,096 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 2+1: 526,079 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 1+2: 441,420 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 1+1: 568,198 ops/s
| 1 CPU + 1 IO  |       2 |   17.6 ms |            568,198 |    11.07 |    17.34 |    17.55 |    17.60 |
| 1 CPU + 2 IO  |       3 |   22.7 ms |            441,420 |    12.73 |    22.38 |    22.60 |    22.65 |
| 2 CPU + 1 IO  |       3 |   19.0 ms |            526,079 |    12.18 |    18.47 |    18.84 |    19.01 |
| 2 CPU + 2 IO  |       4 |   20.8 ms |            481,096 |    11.49 |    20.43 |    20.62 |    20.78 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 3 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 61.9 ms
  • Peak Throughput Rate       : 403,973 ops/sec
  • Latency Distribution       : p50: 38.83ms | p90: 60.29ms | p99: 61.72ms | p99.9: 61.86ms | Max: 61.88ms
  • Memory (RSS)               : Baseline: 71.3 MB | Peak: 100.3 MB | Cooldown: 74.3 MB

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
|        1000 |    4.1 ms |            241,676 |     3.82 |     4.08 |     4.13 |       4.14 |     4.14 |
|        5000 |   16.2 ms |            307,979 |    11.39 |    14.56 |    16.06 |      16.23 |    16.23 |
|       10000 |   27.7 ms |            361,173 |    20.90 |    26.70 |    27.42 |      27.65 |    27.68 |
|       25000 |   66.2 ms |            377,887 |    44.03 |    61.77 |    66.01 |      66.14 |    66.15 |
|       50000 |  149.4 ms |            334,607 |    87.69 |   141.46 |   149.12 |     149.40 |   149.42 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.0 ms |            165,303 |     5.51 |     5.94 |     6.04 |       6.05 |     6.05 |
|        5000 |   19.3 ms |            258,762 |    14.15 |    18.58 |    19.27 |      19.31 |    19.32 |
|       10000 |   37.3 ms |            268,299 |    24.37 |    35.92 |    37.04 |      37.21 |    37.27 |
|       25000 |  102.6 ms |            243,737 |    58.51 |    95.56 |   102.28 |     102.54 |   102.57 |
|       50000 |  202.1 ms |            247,373 |   115.21 |   186.31 |   201.51 |     202.07 |   202.12 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   29.7 ms |             33,706 |    15.63 |    27.05 |    29.43 |      29.67 |    29.67 |
|        5000 |  145.6 ms |             34,352 |    69.98 |   128.60 |   143.92 |     145.41 |   145.55 |
|       10000 |  287.8 ms |             34,751 |   156.05 |   260.29 |   285.19 |     287.53 |   287.75 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 80.4 MB
  • Settled Cooldown RSS   : 59.9 MB (Clean GC release)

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
| Yatta     |      62,334 |     1.00x |    32% | 1.72ms | 2.32ms | 3.22ms |
| Yatta Native |      21,228 |     0.34x |     7% | 4.86ms | 5.82ms | 6.57ms |
| Yatta Native Fast |      38,683 |     0.62x |     1% | 2.36ms | 4.48ms | 4.67ms |
| Raw Bun   |      63,107 |     1.01x |    22% | 1.52ms | 3.36ms | 3.55ms |
| Hono      |      62,759 |     1.01x |     3% | 1.76ms | 1.98ms | 2.54ms |
| Elysia    |      66,201 |     1.06x |     9% | 1.52ms | 2.45ms | 3.54ms |
| Express   |      30,898 |     0.50x |    11% | 3.26ms | 6.15ms | 6.96ms |
| Fastify   |      44,141 |     0.71x |     7% | 2.34ms | 3.59ms | 4.90ms |
| Koa       |      30,353 |     0.49x |     7% | 3.24ms | 6.11ms | 7.01ms |

  Yatta vs Raw Bun gap (1%) is inside run-to-run spread (Yatta 32%, Raw 22%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 32%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
