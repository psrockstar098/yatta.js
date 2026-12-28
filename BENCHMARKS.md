# Yatta Benchmarks

> Last run: `2026-12-28T15:50:32Z` · commit [`8225928`](https://github.com/psrockstar098/yatta.js/commit/8225928151d208b088af34cf4f1d51f706810d09) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 69.6 ms
  • End-to-End Runtime Task Cost    : 0.0252 ms/op
  • Peak RSS Memory        : 189.0 MB
  • RSS Heap Memory             : 69.89 MB
  • Raw Worker IPC Round-Trip      : 0.0179 ms/op
  • Scheduler + Graph Overhead     : 0.0073 ms/op
  • Settled Cooldown RSS   : 59.3 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.58 MB
  • Worker Fleet Event Loop Lag : 10.13 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      77,252 |     1.00x |     4% | 1.39ms | 1.97ms | 2.47ms |
| Raw Bun   |      57,469 |     0.74x |    22% | 1.50ms | 3.06ms | 3.30ms |
| Hono      |      80,133 |     1.04x |     5% | 1.36ms | 1.81ms | 2.61ms |
| Elysia    |      73,210 |     0.95x |    11% | 1.27ms | 3.01ms | 3.09ms |
| Express   |      44,902 |     0.58x |     5% | 2.22ms | 3.71ms | 4.59ms |
| Fastify   |      60,014 |     0.78x |     4% | 1.72ms | 2.78ms | 3.42ms |
| Koa       |      47,117 |     0.61x |    19% | 2.16ms | 3.68ms | 4.51ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               18,136 |       0.25 |       0.27 |       0.27 |       0.27 |
|         100 |     0.6 ms |              154,702 |       0.20 |       0.38 |       0.38 |       0.38 |
|         500 |     1.2 ms |              414,960 |       0.57 |       0.92 |       0.97 |       0.99 |
|        1000 |     2.3 ms |              428,007 |       1.13 |       1.80 |       1.94 |       1.98 |
|        5000 |    15.1 ms |              331,988 |       7.94 |      10.36 |      10.58 |      10.60 |
|       10000 |    34.7 ms |              288,457 |      19.72 |      26.91 |      27.57 |      27.61 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.4 ms |            157,079 |     3.00 |     4.72 |     5.19 |       5.28 |     5.28 |
|        5000 |   16.0 ms |            312,473 |     7.41 |    10.08 |    10.15 |      10.17 |    10.18 |
|       10000 |   34.8 ms |            287,746 |    18.07 |    23.40 |    24.66 |      24.68 |    24.68 |
|       25000 |   56.0 ms |            446,037 |    25.38 |    43.10 |    44.56 |      44.81 |    44.83 |
|       50000 |   98.0 ms |            510,181 |    54.39 |    70.78 |    74.78 |      74.84 |    74.86 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.9 ms |            205,085 |     2.17 |     3.08 |     3.55 |       3.60 |     3.60 |
|        5000 |   16.6 ms |            300,387 |     8.14 |    12.18 |    12.74 |      12.76 |    12.77 |
|       10000 |   42.1 ms |            237,312 |    22.39 |    34.94 |    35.84 |      35.87 |    35.87 |
|       25000 |  105.7 ms |            236,516 |    56.97 |    90.04 |    95.37 |      95.47 |    95.48 |
|       50000 |  179.0 ms |            279,269 |    98.36 |   146.59 |   154.85 |     155.06 |   155.08 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   19.3 ms |             51,697 |     8.61 |    13.53 |    18.04 |      18.59 |    18.59 |
|        5000 |   64.3 ms |             77,739 |    33.14 |    55.98 |    61.54 |      62.20 |    62.27 |
|       10000 |  136.1 ms |             73,480 |    67.26 |   117.77 |   130.84 |     132.45 |   132.63 |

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
  • Raw Worker IPC Round-Trip      : 0.0179 ms/op
  • End-to-End Runtime Task Cost    : 0.0252 ms/op
  • Scheduler + Graph Overhead     : 0.0073 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               18,136 |       0.25 |       0.27 |       0.27 |       0.27 |
|         100 |     0.6 ms |              154,702 |       0.20 |       0.38 |       0.38 |       0.38 |
|         500 |     1.2 ms |              414,960 |       0.57 |       0.92 |       0.97 |       0.99 |
|        1000 |     2.3 ms |              428,007 |       1.13 |       1.80 |       1.94 |       1.98 |
|        5000 |    15.1 ms |              331,988 |       7.94 |      10.36 |      10.58 |      10.60 |
|       10000 |    34.7 ms |              288,457 |      19.72 |      26.91 |      27.57 |      27.61 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.13 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.89 MB
  • V8/JSC Heap Used             : 13.58 MB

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
| 1 CPU + 1 IO  |       2 |   42.4 ms |            235,980 |    20.05 |    32.32 |    32.40 |    32.41 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   30.9 ms |            323,320 |    13.11 |    22.44 |    23.08 |    23.12 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   29.5 ms |            338,608 |    14.93 |    23.57 |    23.76 |    23.84 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   25.9 ms |            386,226 |    12.76 |    19.24 |    20.36 |    20.55 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 69.6 ms
  • Peak Throughput Rate       : 359,432 ops/sec
  • Latency Distribution       : p50: 29.22ms | p90: 52.53ms | p99: 53.06ms | p99.9: 53.36ms | Max: 53.39ms
  • Memory (RSS)               : Baseline: 96.1 MB | Peak: 108.7 MB | Cooldown: 81.9 MB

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
|        1000 |    6.4 ms |            157,079 |     3.00 |     4.72 |     5.19 |       5.28 |     5.28 |
|        5000 |   16.0 ms |            312,473 |     7.41 |    10.08 |    10.15 |      10.17 |    10.18 |
|       10000 |   34.8 ms |            287,746 |    18.07 |    23.40 |    24.66 |      24.68 |    24.68 |
|       25000 |   56.0 ms |            446,037 |    25.38 |    43.10 |    44.56 |      44.81 |    44.83 |
|       50000 |   98.0 ms |            510,181 |    54.39 |    70.78 |    74.78 |      74.84 |    74.86 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.9 ms |            205,085 |     2.17 |     3.08 |     3.55 |       3.60 |     3.60 |
|        5000 |   16.6 ms |            300,387 |     8.14 |    12.18 |    12.74 |      12.76 |    12.77 |
|       10000 |   42.1 ms |            237,312 |    22.39 |    34.94 |    35.84 |      35.87 |    35.87 |
|       25000 |  105.7 ms |            236,516 |    56.97 |    90.04 |    95.37 |      95.47 |    95.48 |
|       50000 |  179.0 ms |            279,269 |    98.36 |   146.59 |   154.85 |     155.06 |   155.08 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   19.3 ms |             51,697 |     8.61 |    13.53 |    18.04 |      18.59 |    18.59 |
|        5000 |   64.3 ms |             77,739 |    33.14 |    55.98 |    61.54 |      62.20 |    62.27 |
|       10000 |  136.1 ms |             73,480 |    67.26 |   117.77 |   130.84 |     132.45 |   132.63 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 189.0 MB
  • Settled Cooldown RSS   : 59.3 MB (Clean GC release)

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
| Yatta     |      77,252 |     1.00x |     4% | 1.39ms | 1.97ms | 2.47ms |
| Raw Bun   |      57,469 |     0.74x |    22% | 1.50ms | 3.06ms | 3.30ms |
| Hono      |      80,133 |     1.04x |     5% | 1.36ms | 1.81ms | 2.61ms |
| Elysia    |      73,210 |     0.95x |    11% | 1.27ms | 3.01ms | 3.09ms |
| Express   |      44,902 |     0.58x |     5% | 2.22ms | 3.71ms | 4.59ms |
| Fastify   |      60,014 |     0.78x |     4% | 1.72ms | 2.78ms | 3.42ms |
| Koa       |      47,117 |     0.61x |    19% | 2.16ms | 3.68ms | 4.51ms |

  Yatta dispatch adds about -4.5µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 22%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
