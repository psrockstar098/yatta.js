# Yatta Benchmarks

> Last run: `2026-12-17T13:28:37Z` · commit [`ba95e20`](https://github.com/psrockstar098/yatta.js/commit/ba95e20ebcbc00d5f614c628ad4d928e8a4b6441) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 100.8 ms
  • End-to-End Runtime Task Cost    : 0.0444 ms/op
  • Peak RSS Memory        : 228.1 MB
  • RSS Heap Memory             : 80.84 MB
  • Raw Worker IPC Round-Trip      : 0.0297 ms/op
  • Scheduler + Graph Overhead     : 0.0147 ms/op
  • Settled Cooldown RSS   : 74.3 MB (Clean GC release)
  • V8/JSC Heap Used             : 1.23 MB
  • Worker Fleet Event Loop Lag : 10.13 ms (Zero event-loop freezing ⚡)
```

## Framework comparison

Head-to-head HTTP throughput: one `GET /json` route per framework,
20,000 requests at 100 concurrent connections (keep-alive).
Each framework is measured in its own process, three times, and the median is
reported. `Spread` is how far apart a framework's own runs were — if two
frameworks are within each other's spread, the data does not separate them.

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      40,384 |     1.00x |    18% | 2.07ms | 4.24ms | 4.46ms |
| Raw Bun   |      44,733 |     1.11x |    44% | 2.00ms | 4.54ms | 4.85ms |
| Hono      |      45,087 |     1.12x |    10% | 2.25ms | 3.42ms | 3.97ms |
| Elysia    |      49,002 |     1.21x |    12% | 1.94ms | 3.70ms | 4.73ms |
| Express   |      14,972 |     0.37x |    12% | 7.60ms | 10.93ms | 12.58ms |
| Fastify   |      21,326 |     0.53x |    26% | 6.31ms | 11.02ms | 14.37ms |
| Koa       |      15,593 |     0.39x |     5% | 6.99ms | 10.65ms | 13.86ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,698 |       0.39 |       0.41 |       0.41 |       0.41 |
|         100 |     0.9 ms |              108,601 |       0.35 |       0.46 |       0.48 |       0.48 |
|         500 |     2.8 ms |              176,168 |       1.23 |       1.68 |       1.70 |       1.72 |
|        1000 |     5.4 ms |              183,681 |       2.59 |       3.82 |       3.92 |       3.95 |
|        5000 |    34.1 ms |              146,599 |      19.83 |      21.90 |      23.54 |      23.58 |
|       10000 |    46.2 ms |              216,307 |      24.09 |      37.09 |      37.53 |      37.60 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.6 ms |            115,696 |     4.00 |     5.58 |     6.61 |       6.71 |     6.71 |
|        5000 |   24.6 ms |            202,930 |    10.12 |    16.33 |    16.84 |      16.84 |    16.84 |
|       10000 |   41.9 ms |            238,668 |    21.19 |    31.73 |    32.76 |      32.81 |    32.82 |
|       25000 |  101.2 ms |            247,138 |    50.48 |    70.18 |    73.71 |      73.97 |    73.97 |
|       50000 |  190.8 ms |            262,061 |    94.50 |   145.48 |   157.26 |     157.91 |   157.94 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   13.3 ms |             75,207 |     6.00 |    10.32 |    12.00 |      12.16 |    12.16 |
|        5000 |   56.0 ms |             89,216 |    27.64 |    42.73 |    43.80 |      43.82 |    43.82 |
|       10000 |   93.9 ms |            106,445 |    47.42 |    77.69 |    80.42 |      80.62 |    80.64 |
|       25000 |  214.6 ms |            116,485 |   105.13 |   181.95 |   192.00 |     192.22 |   192.23 |
|       50000 |  426.3 ms |            117,294 |   201.37 |   358.28 |   393.13 |     393.78 |   393.85 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   24.1 ms |             41,467 |    13.33 |    21.01 |    22.83 |      23.20 |    23.20 |
|        5000 |   99.8 ms |             50,099 |    51.09 |    86.93 |    95.72 |      97.29 |    97.40 |
|       10000 |  199.2 ms |             50,211 |    97.43 |   172.73 |   191.51 |     193.96 |   194.31 |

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
  • Raw Worker IPC Round-Trip      : 0.0297 ms/op
  • End-to-End Runtime Task Cost    : 0.0444 ms/op
  • Scheduler + Graph Overhead     : 0.0147 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,698 |       0.39 |       0.41 |       0.41 |       0.41 |
|         100 |     0.9 ms |              108,601 |       0.35 |       0.46 |       0.48 |       0.48 |
|         500 |     2.8 ms |              176,168 |       1.23 |       1.68 |       1.70 |       1.72 |
|        1000 |     5.4 ms |              183,681 |       2.59 |       3.82 |       3.92 |       3.95 |
|        5000 |    34.1 ms |              146,599 |      19.83 |      21.90 |      23.54 |      23.58 |
|       10000 |    46.2 ms |              216,307 |      24.09 |      37.09 |      37.53 |      37.60 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.13 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 80.84 MB
  • V8/JSC Heap Used             : 1.23 MB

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
| 1 CPU + 1 IO  |       2 |   55.9 ms |            178,942 |    26.37 |    40.21 |    41.30 |    41.78 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   44.3 ms |            225,980 |    22.90 |    33.87 |    34.75 |    35.55 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   35.2 ms |            283,774 |    18.32 |    26.01 |    26.55 |    26.80 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   37.3 ms |            268,301 |    18.88 |    28.88 |    29.12 |    29.16 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 100.8 ms
  • Peak Throughput Rate       : 247,988 ops/sec
  • Latency Distribution       : p50: 46.41ms | p90: 80.52ms | p99: 82.98ms | p99.9: 83.09ms | Max: 83.10ms
  • Memory (RSS)               : Baseline: 113.2 MB | Peak: 128.8 MB | Cooldown: 64.4 MB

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
|        1000 |    8.6 ms |            115,696 |     4.00 |     5.58 |     6.61 |       6.71 |     6.71 |
|        5000 |   24.6 ms |            202,930 |    10.12 |    16.33 |    16.84 |      16.84 |    16.84 |
|       10000 |   41.9 ms |            238,668 |    21.19 |    31.73 |    32.76 |      32.81 |    32.82 |
|       25000 |  101.2 ms |            247,138 |    50.48 |    70.18 |    73.71 |      73.97 |    73.97 |
|       50000 |  190.8 ms |            262,061 |    94.50 |   145.48 |   157.26 |     157.91 |   157.94 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   13.3 ms |             75,207 |     6.00 |    10.32 |    12.00 |      12.16 |    12.16 |
|        5000 |   56.0 ms |             89,216 |    27.64 |    42.73 |    43.80 |      43.82 |    43.82 |
|       10000 |   93.9 ms |            106,445 |    47.42 |    77.69 |    80.42 |      80.62 |    80.64 |
|       25000 |  214.6 ms |            116,485 |   105.13 |   181.95 |   192.00 |     192.22 |   192.23 |
|       50000 |  426.3 ms |            117,294 |   201.37 |   358.28 |   393.13 |     393.78 |   393.85 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   24.1 ms |             41,467 |    13.33 |    21.01 |    22.83 |      23.20 |    23.20 |
|        5000 |   99.8 ms |             50,099 |    51.09 |    86.93 |    95.72 |      97.29 |    97.40 |
|       10000 |  199.2 ms |             50,211 |    97.43 |   172.73 |   191.51 |     193.96 |   194.31 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 228.1 MB
  • Settled Cooldown RSS   : 74.3 MB (Clean GC release)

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
| Yatta     |      40,384 |     1.00x |    18% | 2.07ms | 4.24ms | 4.46ms |
| Raw Bun   |      44,733 |     1.11x |    44% | 2.00ms | 4.54ms | 4.85ms |
| Hono      |      45,087 |     1.12x |    10% | 2.25ms | 3.42ms | 3.97ms |
| Elysia    |      49,002 |     1.21x |    12% | 1.94ms | 3.70ms | 4.73ms |
| Express   |      14,972 |     0.37x |    12% | 7.60ms | 10.93ms | 12.58ms |
| Fastify   |      21,326 |     0.53x |    26% | 6.31ms | 11.02ms | 14.37ms |
| Koa       |      15,593 |     0.39x |     5% | 6.99ms | 10.65ms | 13.86ms |

  Yatta dispatch adds about 2.4µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: Yatta's own spread is 18%, so differences smaller
  than that are not resolved by this benchmark. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
