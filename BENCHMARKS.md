# Yatta Benchmarks

> Last run: `2026-12-28T12:40:18Z` · commit [`3a18346`](https://github.com/psrockstar098/yatta.js/commit/3a183463090740ab43cb3fa5f927613f570b2599) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 58.3 ms
  • End-to-End Runtime Task Cost    : 0.0244 ms/op
  • Peak RSS Memory        : 159.9 MB
  • RSS Heap Memory             : 69.99 MB
  • Raw Worker IPC Round-Trip      : 0.0180 ms/op
  • Scheduler + Graph Overhead     : 0.0064 ms/op
  • Settled Cooldown RSS   : 72.2 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.77 MB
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
| Yatta     |      79,481 |     1.00x |     3% | 1.39ms | 1.77ms | 2.26ms |
| Raw Bun   |      61,551 |     0.77x |    20% | 1.45ms | 3.05ms | 3.66ms |
| Hono      |      81,739 |     1.03x |     6% | 1.34ms | 1.79ms | 2.42ms |
| Elysia    |      62,620 |     0.79x |    19% | 1.44ms | 3.04ms | 3.15ms |
| Express   |      46,848 |     0.59x |    19% | 2.15ms | 3.59ms | 4.48ms |
| Fastify   |      60,524 |     0.76x |    13% | 1.71ms | 2.80ms | 3.53ms |
| Koa       |      49,244 |     0.62x |     9% | 2.04ms | 3.47ms | 4.19ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               16,997 |       0.27 |       0.28 |       0.28 |       0.28 |
|         100 |     0.8 ms |              120,464 |       0.16 |       0.40 |       0.46 |       0.46 |
|         500 |     1.2 ms |              410,300 |       0.59 |       0.97 |       1.03 |       1.06 |
|        1000 |     3.0 ms |              335,102 |       1.60 |       2.38 |       2.56 |       2.60 |
|        5000 |    13.3 ms |              376,647 |       7.50 |       8.80 |       8.82 |       8.83 |
|       10000 |    25.0 ms |              400,795 |      12.03 |      16.95 |      18.40 |      18.56 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.8 ms |            127,673 |     3.30 |     5.41 |     6.68 |       6.78 |     6.78 |
|        5000 |   20.6 ms |            242,170 |    12.07 |    14.12 |    14.17 |      14.19 |    14.19 |
|       10000 |   29.8 ms |            335,039 |    11.63 |    18.88 |    19.63 |      19.73 |    19.74 |
|       25000 |   61.2 ms |            408,606 |    25.78 |    38.26 |    42.54 |      42.58 |    42.58 |
|       50000 |  119.2 ms |            419,289 |    55.12 |    90.79 |    98.98 |     100.33 |   100.34 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.0 ms |            166,917 |     2.79 |     3.48 |     3.97 |       4.04 |     4.04 |
|        5000 |   18.1 ms |            275,762 |    10.22 |    14.90 |    15.35 |      15.36 |    15.37 |
|       10000 |   34.1 ms |            292,920 |    15.32 |    26.38 |    27.28 |      27.28 |    27.28 |
|       25000 |   90.7 ms |            275,669 |    46.75 |    73.95 |    76.89 |      77.10 |    77.10 |
|       50000 |  164.6 ms |            303,768 |    84.98 |   132.59 |   141.99 |     142.27 |   142.29 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   18.3 ms |             54,666 |    10.45 |    15.24 |    16.43 |      16.61 |    16.61 |
|        5000 |   66.3 ms |             75,383 |    31.84 |    58.08 |    64.40 |      64.99 |    65.08 |
|       10000 |  137.3 ms |             72,826 |    67.38 |   119.73 |   132.67 |     133.95 |   134.17 |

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
  • Raw Worker IPC Round-Trip      : 0.0180 ms/op
  • End-to-End Runtime Task Cost    : 0.0244 ms/op
  • Scheduler + Graph Overhead     : 0.0064 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               16,997 |       0.27 |       0.28 |       0.28 |       0.28 |
|         100 |     0.8 ms |              120,464 |       0.16 |       0.40 |       0.46 |       0.46 |
|         500 |     1.2 ms |              410,300 |       0.59 |       0.97 |       1.03 |       1.06 |
|        1000 |     3.0 ms |              335,102 |       1.60 |       2.38 |       2.56 |       2.60 |
|        5000 |    13.3 ms |              376,647 |       7.50 |       8.80 |       8.82 |       8.83 |
|       10000 |    25.0 ms |              400,795 |      12.03 |      16.95 |      18.40 |      18.56 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.99 MB
  • V8/JSC Heap Used             : 13.77 MB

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
| 1 CPU + 1 IO  |       2 |   34.4 ms |            291,053 |    16.58 |    23.06 |    24.21 |    24.22 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   28.2 ms |            354,394 |    15.75 |    21.44 |    21.55 |    21.56 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   31.7 ms |            314,971 |    16.36 |    25.25 |    26.26 |    26.51 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   22.2 ms |            449,846 |     9.79 |    16.65 |    16.73 |    16.75 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 58.3 ms
  • Peak Throughput Rate       : 428,508 ops/sec
  • Latency Distribution       : p50: 29.08ms | p90: 45.95ms | p99: 47.28ms | p99.9: 47.29ms | Max: 47.30ms
  • Memory (RSS)               : Baseline: 98.3 MB | Peak: 107.0 MB | Cooldown: 78.4 MB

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
|        1000 |    7.8 ms |            127,673 |     3.30 |     5.41 |     6.68 |       6.78 |     6.78 |
|        5000 |   20.6 ms |            242,170 |    12.07 |    14.12 |    14.17 |      14.19 |    14.19 |
|       10000 |   29.8 ms |            335,039 |    11.63 |    18.88 |    19.63 |      19.73 |    19.74 |
|       25000 |   61.2 ms |            408,606 |    25.78 |    38.26 |    42.54 |      42.58 |    42.58 |
|       50000 |  119.2 ms |            419,289 |    55.12 |    90.79 |    98.98 |     100.33 |   100.34 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.0 ms |            166,917 |     2.79 |     3.48 |     3.97 |       4.04 |     4.04 |
|        5000 |   18.1 ms |            275,762 |    10.22 |    14.90 |    15.35 |      15.36 |    15.37 |
|       10000 |   34.1 ms |            292,920 |    15.32 |    26.38 |    27.28 |      27.28 |    27.28 |
|       25000 |   90.7 ms |            275,669 |    46.75 |    73.95 |    76.89 |      77.10 |    77.10 |
|       50000 |  164.6 ms |            303,768 |    84.98 |   132.59 |   141.99 |     142.27 |   142.29 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   18.3 ms |             54,666 |    10.45 |    15.24 |    16.43 |      16.61 |    16.61 |
|        5000 |   66.3 ms |             75,383 |    31.84 |    58.08 |    64.40 |      64.99 |    65.08 |
|       10000 |  137.3 ms |             72,826 |    67.38 |   119.73 |   132.67 |     133.95 |   134.17 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 159.9 MB
  • Settled Cooldown RSS   : 72.2 MB (Clean GC release)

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
| Yatta     |      79,481 |     1.00x |     3% | 1.39ms | 1.77ms | 2.26ms |
| Raw Bun   |      61,551 |     0.77x |    20% | 1.45ms | 3.05ms | 3.66ms |
| Hono      |      81,739 |     1.03x |     6% | 1.34ms | 1.79ms | 2.42ms |
| Elysia    |      62,620 |     0.79x |    19% | 1.44ms | 3.04ms | 3.15ms |
| Express   |      46,848 |     0.59x |    19% | 2.15ms | 3.59ms | 4.48ms |
| Fastify   |      60,524 |     0.76x |    13% | 1.71ms | 2.80ms | 3.53ms |
| Koa       |      49,244 |     0.62x |     9% | 2.04ms | 3.47ms | 4.19ms |

  Yatta dispatch adds about -3.7µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 20%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
