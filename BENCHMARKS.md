# Yatta Benchmarks

> Last run: `2026-12-29T03:14:07Z` · commit [`5783806`](https://github.com/psrockstar098/yatta.js/commit/5783806689137acaeb4208b690353a81a0ff2479) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 81.1 ms
  • End-to-End Runtime Task Cost    : 0.0349 ms/op
  • Peak RSS Memory        : 163.6 MB
  • RSS Heap Memory             : 69.75 MB
  • Raw Worker IPC Round-Trip      : 0.0310 ms/op
  • Scheduler + Graph Overhead     : 0.0039 ms/op
  • Settled Cooldown RSS   : 63.6 MB (Clean GC release)
  • V8/JSC Heap Used             : 1.06 MB
  • Worker Fleet Event Loop Lag : 10.14 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      61,340 |     1.00x |    23% | 1.78ms | 2.28ms | 3.15ms |
| Raw Bun   |      66,543 |     1.08x |    43% | 1.52ms | 2.36ms | 3.59ms |
| Hono      |      58,631 |     0.96x |    28% | 1.78ms | 2.61ms | 4.20ms |
| Elysia    |      66,381 |     1.08x |    10% | 1.58ms | 2.36ms | 3.55ms |
| Express   |      27,784 |     0.45x |    18% | 3.62ms | 6.73ms | 7.83ms |
| Fastify   |      40,293 |     0.66x |    10% | 2.57ms | 4.02ms | 5.61ms |
| Koa       |      28,080 |     0.46x |     7% | 3.52ms | 6.46ms | 7.93ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,191 |       0.41 |       0.42 |       0.42 |       0.42 |
|         100 |     1.2 ms |               83,502 |       0.51 |       0.73 |       0.78 |       0.78 |
|         500 |     1.7 ms |              297,500 |       0.76 |       1.37 |       1.44 |       1.48 |
|        1000 |     4.0 ms |              248,805 |       2.02 |       3.14 |       3.38 |       3.43 |
|        5000 |    23.2 ms |              215,671 |      12.51 |      16.65 |      16.80 |      16.81 |
|       10000 |    45.7 ms |              218,699 |      23.72 |      32.89 |      35.56 |      35.59 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   14.4 ms |             69,425 |     8.29 |    10.08 |    12.83 |      13.00 |    13.00 |
|        5000 |   18.9 ms |            264,498 |     8.81 |     9.66 |    10.14 |      10.58 |    10.64 |
|       10000 |   43.1 ms |            231,843 |    23.31 |    31.46 |    32.43 |      32.67 |    32.69 |
|       25000 |   91.9 ms |            271,967 |    46.14 |    71.12 |    73.82 |      74.06 |    74.09 |
|       50000 |  142.2 ms |            351,544 |    68.94 |   104.35 |   112.36 |     112.43 |   112.44 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.3 ms |            137,194 |     3.45 |     4.93 |     5.46 |       5.74 |     5.74 |
|        5000 |   21.6 ms |            231,763 |    11.25 |    15.68 |    16.46 |      16.48 |    16.48 |
|       10000 |   42.5 ms |            235,370 |    22.94 |    33.26 |    34.55 |      34.67 |    34.68 |
|       25000 |  129.4 ms |            193,257 |    68.51 |   110.05 |   115.11 |     115.15 |   115.15 |
|       50000 |  247.4 ms |            202,111 |   119.58 |   197.32 |   214.57 |     215.14 |   215.17 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   26.3 ms |             38,037 |    13.21 |    23.55 |    25.29 |      25.44 |    25.44 |
|        5000 |   92.2 ms |             54,257 |    46.48 |    81.12 |    89.02 |      89.94 |    90.03 |
|       10000 |  191.6 ms |             52,205 |    97.00 |   168.65 |   184.93 |     187.23 |   187.53 |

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
  • Raw Worker IPC Round-Trip      : 0.0310 ms/op
  • End-to-End Runtime Task Cost    : 0.0349 ms/op
  • Scheduler + Graph Overhead     : 0.0039 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,191 |       0.41 |       0.42 |       0.42 |       0.42 |
|         100 |     1.2 ms |               83,502 |       0.51 |       0.73 |       0.78 |       0.78 |
|         500 |     1.7 ms |              297,500 |       0.76 |       1.37 |       1.44 |       1.48 |
|        1000 |     4.0 ms |              248,805 |       2.02 |       3.14 |       3.38 |       3.43 |
|        5000 |    23.2 ms |              215,671 |      12.51 |      16.65 |      16.80 |      16.81 |
|       10000 |    45.7 ms |              218,699 |      23.72 |      32.89 |      35.56 |      35.59 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.14 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.75 MB
  • V8/JSC Heap Used             : 1.06 MB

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
| 1 CPU + 1 IO  |       2 |   51.7 ms |            193,278 |    23.67 |    37.22 |    37.48 |    37.50 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   37.1 ms |            269,682 |    19.90 |    27.02 |    27.05 |    27.06 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   29.3 ms |            341,875 |    14.85 |    21.25 |    21.50 |    21.61 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   29.4 ms |            340,422 |    15.11 |    22.53 |    22.80 |    22.81 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 81.1 ms
  • Peak Throughput Rate       : 308,345 ops/sec
  • Latency Distribution       : p50: 39.42ms | p90: 62.64ms | p99: 64.04ms | p99.9: 64.14ms | Max: 64.15ms
  • Memory (RSS)               : Baseline: 95.4 MB | Peak: 113.1 MB | Cooldown: 85.3 MB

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
|        1000 |   14.4 ms |             69,425 |     8.29 |    10.08 |    12.83 |      13.00 |    13.00 |
|        5000 |   18.9 ms |            264,498 |     8.81 |     9.66 |    10.14 |      10.58 |    10.64 |
|       10000 |   43.1 ms |            231,843 |    23.31 |    31.46 |    32.43 |      32.67 |    32.69 |
|       25000 |   91.9 ms |            271,967 |    46.14 |    71.12 |    73.82 |      74.06 |    74.09 |
|       50000 |  142.2 ms |            351,544 |    68.94 |   104.35 |   112.36 |     112.43 |   112.44 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.3 ms |            137,194 |     3.45 |     4.93 |     5.46 |       5.74 |     5.74 |
|        5000 |   21.6 ms |            231,763 |    11.25 |    15.68 |    16.46 |      16.48 |    16.48 |
|       10000 |   42.5 ms |            235,370 |    22.94 |    33.26 |    34.55 |      34.67 |    34.68 |
|       25000 |  129.4 ms |            193,257 |    68.51 |   110.05 |   115.11 |     115.15 |   115.15 |
|       50000 |  247.4 ms |            202,111 |   119.58 |   197.32 |   214.57 |     215.14 |   215.17 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   26.3 ms |             38,037 |    13.21 |    23.55 |    25.29 |      25.44 |    25.44 |
|        5000 |   92.2 ms |             54,257 |    46.48 |    81.12 |    89.02 |      89.94 |    90.03 |
|       10000 |  191.6 ms |             52,205 |    97.00 |   168.65 |   184.93 |     187.23 |   187.53 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 163.6 MB
  • Settled Cooldown RSS   : 63.6 MB (Clean GC release)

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
| Yatta     |      61,340 |     1.00x |    23% | 1.78ms | 2.28ms | 3.15ms |
| Raw Bun   |      66,543 |     1.08x |    43% | 1.52ms | 2.36ms | 3.59ms |
| Hono      |      58,631 |     0.96x |    28% | 1.78ms | 2.61ms | 4.20ms |
| Elysia    |      66,381 |     1.08x |    10% | 1.58ms | 2.36ms | 3.55ms |
| Express   |      27,784 |     0.45x |    18% | 3.62ms | 6.73ms | 7.83ms |
| Fastify   |      40,293 |     0.66x |    10% | 2.57ms | 4.02ms | 5.61ms |
| Koa       |      28,080 |     0.46x |     7% | 3.52ms | 6.46ms | 7.93ms |

  Yatta vs Raw Bun gap (8%) is inside run-to-run spread (Yatta 23%, Raw 43%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 43%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
