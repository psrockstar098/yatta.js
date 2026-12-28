# Yatta Benchmarks

> Last run: `2026-12-28T16:12:35Z` · commit [`02bdbc9`](https://github.com/psrockstar098/yatta.js/commit/02bdbc9aedd055e44a17180fec7518c7137f7dbf) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 55.7 ms
  • End-to-End Runtime Task Cost    : 0.0220 ms/op
  • Peak RSS Memory        : 177.0 MB
  • RSS Heap Memory             : 70.12 MB
  • Raw Worker IPC Round-Trip      : 0.0153 ms/op
  • Scheduler + Graph Overhead     : 0.0067 ms/op
  • Settled Cooldown RSS   : 68.5 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.61 MB
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      77,882 |     1.00x |    26% | 1.41ms | 1.87ms | 2.23ms |
| Raw Bun   |      60,473 |     0.78x |    35% | 1.47ms | 3.07ms | 3.20ms |
| Hono      |      78,093 |     1.00x |     5% | 1.39ms | 1.95ms | 2.44ms |
| Elysia    |      71,727 |     0.92x |    18% | 1.30ms | 3.06ms | 3.16ms |
| Express   |      44,603 |     0.57x |    11% | 2.20ms | 3.66ms | 4.74ms |
| Fastify   |      58,729 |     0.75x |     5% | 1.81ms | 2.75ms | 3.31ms |
| Koa       |      48,008 |     0.62x |     6% | 2.10ms | 3.58ms | 4.55ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               15,690 |       0.29 |       0.30 |       0.30 |       0.30 |
|         100 |     0.4 ms |              229,617 |       0.19 |       0.33 |       0.37 |       0.37 |
|         500 |     2.0 ms |              252,853 |       0.85 |       1.06 |       1.08 |       1.10 |
|        1000 |     2.4 ms |              424,081 |       1.22 |       1.93 |       2.04 |       2.07 |
|        5000 |    15.4 ms |              324,573 |       8.50 |      10.92 |      11.09 |      11.12 |
|       10000 |    23.1 ms |              433,712 |      12.01 |      17.29 |      17.45 |      17.46 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.3 ms |            137,592 |     2.84 |     3.93 |     5.04 |       5.34 |     5.34 |
|        5000 |   18.1 ms |            276,280 |     8.43 |    11.81 |    12.01 |      12.05 |    12.05 |
|       10000 |   31.4 ms |            318,304 |    14.96 |    23.09 |    24.10 |      24.20 |    24.20 |
|       25000 |   48.5 ms |            515,888 |    26.32 |    31.76 |    33.66 |      33.68 |    33.68 |
|       50000 |  127.5 ms |            392,283 |    61.42 |    93.61 |   101.90 |     102.13 |   102.14 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.3 ms |            188,351 |     2.43 |     3.63 |     4.20 |       4.28 |     4.28 |
|        5000 |   22.4 ms |            223,062 |    11.37 |    15.45 |    16.00 |      16.04 |    16.04 |
|       10000 |   39.0 ms |            256,115 |    19.19 |    30.84 |    31.68 |      31.72 |    31.72 |
|       25000 |   98.4 ms |            254,107 |    50.68 |    80.73 |    85.47 |      85.56 |    85.57 |
|       50000 |  198.6 ms |            251,743 |    99.32 |   163.60 |   174.79 |     174.94 |   174.94 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.2 ms |             61,638 |     8.30 |    14.10 |    15.34 |      15.46 |    15.46 |
|        5000 |   68.0 ms |             73,511 |    35.39 |    59.80 |    64.71 |      65.11 |    65.17 |
|       10000 |  130.1 ms |             76,844 |    69.12 |   113.68 |   126.05 |     127.29 |   127.47 |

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
  • Raw Worker IPC Round-Trip      : 0.0153 ms/op
  • End-to-End Runtime Task Cost    : 0.0220 ms/op
  • Scheduler + Graph Overhead     : 0.0067 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               15,690 |       0.29 |       0.30 |       0.30 |       0.30 |
|         100 |     0.4 ms |              229,617 |       0.19 |       0.33 |       0.37 |       0.37 |
|         500 |     2.0 ms |              252,853 |       0.85 |       1.06 |       1.08 |       1.10 |
|        1000 |     2.4 ms |              424,081 |       1.22 |       1.93 |       2.04 |       2.07 |
|        5000 |    15.4 ms |              324,573 |       8.50 |      10.92 |      11.09 |      11.12 |
|       10000 |    23.1 ms |              433,712 |      12.01 |      17.29 |      17.45 |      17.46 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 70.12 MB
  • V8/JSC Heap Used             : 13.61 MB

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
| 1 CPU + 1 IO  |       2 |   36.5 ms |            273,818 |    19.86 |    26.17 |    27.62 |    27.67 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   26.3 ms |            379,945 |    12.65 |    19.38 |    19.39 |    19.40 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   23.3 ms |            428,453 |     9.99 |    17.00 |    18.58 |    18.72 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   22.6 ms |            443,246 |    10.01 |    17.05 |    17.06 |    17.07 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 55.7 ms
  • Peak Throughput Rate       : 448,751 ops/sec
  • Latency Distribution       : p50: 26.59ms | p90: 42.38ms | p99: 43.31ms | p99.9: 43.59ms | Max: 43.62ms
  • Memory (RSS)               : Baseline: 94.9 MB | Peak: 107.9 MB | Cooldown: 82.1 MB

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
|        1000 |    7.3 ms |            137,592 |     2.84 |     3.93 |     5.04 |       5.34 |     5.34 |
|        5000 |   18.1 ms |            276,280 |     8.43 |    11.81 |    12.01 |      12.05 |    12.05 |
|       10000 |   31.4 ms |            318,304 |    14.96 |    23.09 |    24.10 |      24.20 |    24.20 |
|       25000 |   48.5 ms |            515,888 |    26.32 |    31.76 |    33.66 |      33.68 |    33.68 |
|       50000 |  127.5 ms |            392,283 |    61.42 |    93.61 |   101.90 |     102.13 |   102.14 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.3 ms |            188,351 |     2.43 |     3.63 |     4.20 |       4.28 |     4.28 |
|        5000 |   22.4 ms |            223,062 |    11.37 |    15.45 |    16.00 |      16.04 |    16.04 |
|       10000 |   39.0 ms |            256,115 |    19.19 |    30.84 |    31.68 |      31.72 |    31.72 |
|       25000 |   98.4 ms |            254,107 |    50.68 |    80.73 |    85.47 |      85.56 |    85.57 |
|       50000 |  198.6 ms |            251,743 |    99.32 |   163.60 |   174.79 |     174.94 |   174.94 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.2 ms |             61,638 |     8.30 |    14.10 |    15.34 |      15.46 |    15.46 |
|        5000 |   68.0 ms |             73,511 |    35.39 |    59.80 |    64.71 |      65.11 |    65.17 |
|       10000 |  130.1 ms |             76,844 |    69.12 |   113.68 |   126.05 |     127.29 |   127.47 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 177.0 MB
  • Settled Cooldown RSS   : 68.5 MB (Clean GC release)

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
| Yatta     |      77,882 |     1.00x |    26% | 1.41ms | 1.87ms | 2.23ms |
| Raw Bun   |      60,473 |     0.78x |    35% | 1.47ms | 3.07ms | 3.20ms |
| Hono      |      78,093 |     1.00x |     5% | 1.39ms | 1.95ms | 2.44ms |
| Elysia    |      71,727 |     0.92x |    18% | 1.30ms | 3.06ms | 3.16ms |
| Express   |      44,603 |     0.57x |    11% | 2.20ms | 3.66ms | 4.74ms |
| Fastify   |      58,729 |     0.75x |     5% | 1.81ms | 2.75ms | 3.31ms |
| Koa       |      48,008 |     0.62x |     6% | 2.10ms | 3.58ms | 4.55ms |

  Yatta vs Raw Bun gap (22%) is inside run-to-run spread (Yatta 26%, Raw 35%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 35%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
