# Yatta Benchmarks

> Last run: `2026-12-13T20:33:37Z` · commit [`9fa9f4b`](https://github.com/psrockstar098/yatta.js/commit/9fa9f4babf3f26a429937e8ce83512add7c9fdde) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 116.3 ms
  • End-to-End Runtime Task Cost    : 0.0262 ms/op
  • Peak RSS Memory        : 229.2 MB
  • RSS Heap Memory             : 90.86 MB
  • Raw Worker IPC Round-Trip      : 0.0181 ms/op
  • Scheduler + Graph Overhead     : 0.0081 ms/op
  • Settled Cooldown RSS   : 75.0 MB (Clean GC release)
  • V8/JSC Heap Used             : 7.23 MB
  • Worker Fleet Event Loop Lag : 10.14 ms (Zero event-loop freezing ⚡)
```

## Framework comparison

Head-to-head HTTP throughput: one `GET /json` route per framework,
20,000 requests at 100 concurrent connections (keep-alive).
Each framework is measured in its own process, three times, and the median is
reported. `Spread` is how far apart a framework's own runs were — if two
frameworks are within each other's spread, the data does not separate them.

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      61,612 |     1.00x |     4% | 1.66ms | 2.44ms | 3.09ms |
| Raw Bun   |      45,942 |     0.75x |     5% | 1.87ms | 3.89ms | 4.11ms |
| Hono      |      64,900 |     1.05x |    12% | 1.64ms | 3.01ms | 3.67ms |
| Elysia    |      51,973 |     0.84x |    22% | 1.56ms | 3.49ms | 3.91ms |
| Express   |      24,641 |     0.40x |     9% | 4.31ms | 7.06ms | 7.93ms |
| Fastify   |      33,718 |     0.55x |     4% | 2.72ms | 5.02ms | 6.48ms |
| Koa       |      25,912 |     0.42x |    14% | 3.73ms | 6.53ms | 8.21ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,209 |       0.32 |       0.36 |       0.36 |       0.36 |
|         100 |     0.7 ms |              146,171 |       0.22 |       0.40 |       0.44 |       0.44 |
|         500 |     1.9 ms |              269,642 |       0.84 |       1.04 |       1.06 |       1.08 |
|        1000 |     2.8 ms |              358,796 |       1.37 |       1.71 |       1.79 |       1.82 |
|        5000 |    22.0 ms |              227,112 |      13.05 |      15.01 |      15.11 |      15.13 |
|       10000 |    48.6 ms |              205,638 |      24.06 |      37.90 |      39.96 |      40.09 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.8 ms |            147,721 |     2.83 |     3.99 |     5.23 |       5.53 |     5.53 |
|        5000 |   23.6 ms |            211,717 |    11.36 |    17.59 |    18.06 |      18.12 |    18.12 |
|       10000 |   43.8 ms |            228,271 |    25.30 |    35.01 |    36.20 |      36.26 |    36.26 |
|       25000 |   94.6 ms |            264,246 |    49.01 |    72.11 |    76.06 |      77.48 |    77.51 |
|       50000 |  218.3 ms |            229,020 |   111.61 |   178.79 |   191.70 |     191.93 |   191.94 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.6 ms |            104,080 |     4.71 |     7.15 |     8.43 |       8.52 |     8.52 |
|        5000 |   34.9 ms |            143,241 |    17.80 |    27.15 |    28.16 |      28.20 |    28.20 |
|       10000 |   75.9 ms |            131,714 |    42.91 |    65.49 |    68.04 |      68.12 |    68.12 |
|       25000 |  211.0 ms |            118,501 |   105.64 |   184.72 |   196.81 |     197.24 |   197.27 |
|       50000 |  433.6 ms |            115,321 |   224.32 |   370.77 |   397.52 |     398.28 |   398.34 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   20.4 ms |             49,097 |     9.41 |    17.63 |    19.43 |      19.66 |    19.66 |
|        5000 |   76.2 ms |             65,633 |    34.15 |    62.44 |    72.82 |      74.02 |    74.12 |
|       10000 |  140.7 ms |             71,082 |    69.03 |   122.92 |   135.16 |     137.37 |   137.58 |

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
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
[1] Layer Overhead Decomposition (Micro-benchmarking 2,000 calls each):
  • Raw Worker IPC Round-Trip      : 0.0181 ms/op
  • End-to-End Runtime Task Cost    : 0.0262 ms/op
  • Scheduler + Graph Overhead     : 0.0081 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,209 |       0.32 |       0.36 |       0.36 |       0.36 |
|         100 |     0.7 ms |              146,171 |       0.22 |       0.40 |       0.44 |       0.44 |
|         500 |     1.9 ms |              269,642 |       0.84 |       1.04 |       1.06 |       1.08 |
|        1000 |     2.8 ms |              358,796 |       1.37 |       1.71 |       1.79 |       1.82 |
|        5000 |    22.0 ms |              227,112 |      13.05 |      15.01 |      15.11 |      15.13 |
|       10000 |    48.6 ms |              205,638 |      24.06 |      37.90 |      39.96 |      40.09 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.14 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 90.86 MB
  • V8/JSC Heap Used             : 7.23 MB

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
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 1 IO  |       2 |   58.5 ms |            170,810 |    24.11 |    46.00 |    47.39 |    47.47 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   47.0 ms |            212,853 |    24.23 |    36.84 |    37.56 |    37.61 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   45.5 ms |            219,774 |    15.95 |    34.84 |    36.60 |    37.31 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   43.5 ms |            229,676 |    21.33 |    33.15 |    34.01 |    34.08 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 116.3 ms
  • Peak Throughput Rate       : 214,890 ops/sec
  • Latency Distribution       : p50: 56.87ms | p90: 89.01ms | p99: 92.14ms | p99.9: 92.20ms | Max: 92.22ms
  • Memory (RSS)               : Baseline: 105.5 MB | Peak: 130.8 MB | Cooldown: 104.6 MB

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
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
📊 [WORKLOAD 1] Zero-Delay FastPing (IPC & Scheduler Baseline):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.8 ms |            147,721 |     2.83 |     3.99 |     5.23 |       5.53 |     5.53 |
|        5000 |   23.6 ms |            211,717 |    11.36 |    17.59 |    18.06 |      18.12 |    18.12 |
|       10000 |   43.8 ms |            228,271 |    25.30 |    35.01 |    36.20 |      36.26 |    36.26 |
|       25000 |   94.6 ms |            264,246 |    49.01 |    72.11 |    76.06 |      77.48 |    77.51 |
|       50000 |  218.3 ms |            229,020 |   111.61 |   178.79 |   191.70 |     191.93 |   191.94 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.6 ms |            104,080 |     4.71 |     7.15 |     8.43 |       8.52 |     8.52 |
|        5000 |   34.9 ms |            143,241 |    17.80 |    27.15 |    28.16 |      28.20 |    28.20 |
|       10000 |   75.9 ms |            131,714 |    42.91 |    65.49 |    68.04 |      68.12 |    68.12 |
|       25000 |  211.0 ms |            118,501 |   105.64 |   184.72 |   196.81 |     197.24 |   197.27 |
|       50000 |  433.6 ms |            115,321 |   224.32 |   370.77 |   397.52 |     398.28 |   398.34 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   20.4 ms |             49,097 |     9.41 |    17.63 |    19.43 |      19.66 |    19.66 |
|        5000 |   76.2 ms |             65,633 |    34.15 |    62.44 |    72.82 |      74.02 |    74.12 |
|       10000 |  140.7 ms |             71,082 |    69.03 |   122.92 |   135.16 |     137.37 |   137.58 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 229.2 MB
  • Settled Cooldown RSS   : 75.0 MB (Clean GC release)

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
Load:   20,000 requests, 100 concurrent, keep-alive
Method: one process per framework, 3 repetitions each, median reported

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      61,612 |     1.00x |     4% | 1.66ms | 2.44ms | 3.09ms |
| Raw Bun   |      45,942 |     0.75x |     5% | 1.87ms | 3.89ms | 4.11ms |
| Hono      |      64,900 |     1.05x |    12% | 1.64ms | 3.01ms | 3.67ms |
| Elysia    |      51,973 |     0.84x |    22% | 1.56ms | 3.49ms | 3.91ms |
| Express   |      24,641 |     0.40x |     9% | 4.31ms | 7.06ms | 7.93ms |
| Fastify   |      33,718 |     0.55x |     4% | 2.72ms | 5.02ms | 6.48ms |
| Koa       |      25,912 |     0.42x |    14% | 3.73ms | 6.53ms | 8.21ms |

  Yatta dispatch adds about -5.5µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
