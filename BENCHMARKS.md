# Yatta Benchmarks

> Last run: `2026-12-12T17:32:22Z` · commit [`11ca435`](https://github.com/psrockstar098/yatta.js/commit/11ca435ab44e0a16d65a31e24d79ddff91fb4f3d) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 62.7 ms
  • End-to-End Runtime Task Cost    : 0.0210 ms/op
  • Peak RSS Memory        : 206.6 MB
  • RSS Heap Memory             : 98.28 MB
  • Raw Worker IPC Round-Trip      : 0.0184 ms/op
  • Scheduler + Graph Overhead     : 0.0026 ms/op
  • Settled Cooldown RSS   : 83.8 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.69 MB
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)
```

## Framework comparison

Head-to-head HTTP throughput: one `GET /json` route per framework,
20,000 requests at 100 concurrent connections (keep-alive).
Each framework is measured in its own process, three times, and the median is
reported. `Spread` is how far apart a framework's own runs were — if two
frameworks are within each other's spread, the data does not separate them.

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      61,310 |     1.00x |    23% | 1.62ms | 3.35ms | 4.14ms |
| Raw Bun   |      56,722 |     0.93x |    11% | 1.53ms | 3.31ms | 3.46ms |
| Hono      |      66,056 |     1.08x |    21% | 1.47ms | 2.97ms | 3.46ms |
| Elysia    |      61,075 |     1.00x |    14% | 1.51ms | 3.21ms | 3.28ms |
| Express   |      37,415 |     0.61x |     3% | 2.66ms | 4.46ms | 5.38ms |
| Fastify   |      51,346 |     0.84x |     8% | 1.71ms | 3.09ms | 4.66ms |
| Koa       |      42,763 |     0.70x |    19% | 2.49ms | 5.86ms | 12.19ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               21,926 |       0.22 |       0.24 |       0.24 |       0.24 |
|         100 |     0.5 ms |              188,160 |       0.18 |       0.34 |       0.34 |       0.34 |
|         500 |     1.2 ms |              417,667 |       0.58 |       0.95 |       0.99 |       1.01 |
|        1000 |     2.4 ms |              415,465 |       1.03 |       1.60 |       1.68 |       1.70 |
|        5000 |    12.9 ms |              388,760 |       6.54 |       8.78 |       8.80 |       8.82 |
|       10000 |    24.5 ms |              407,591 |      12.71 |      19.40 |      19.43 |      19.44 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.9 ms |            203,664 |     2.19 |     3.13 |     3.88 |       4.06 |     4.06 |
|        5000 |   15.9 ms |            314,559 |     6.39 |    10.50 |    11.16 |      11.17 |    11.17 |
|       10000 |   25.8 ms |            387,882 |    14.73 |    20.87 |    21.32 |      21.38 |    21.39 |
|       25000 |   68.9 ms |            363,107 |    35.02 |    50.43 |    53.28 |      53.31 |    53.32 |
|       50000 |  118.2 ms |            422,939 |    58.33 |    87.83 |    96.25 |      96.61 |    96.63 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.5 ms |            117,571 |     3.95 |     6.39 |     7.25 |       7.54 |     7.54 |
|        5000 |   38.0 ms |            131,508 |    18.68 |    31.55 |    32.37 |      32.39 |    32.39 |
|       10000 |   52.1 ms |            192,084 |    25.77 |    43.67 |    45.90 |      45.99 |    46.00 |
|       25000 |  164.6 ms |            151,842 |    87.47 |   141.74 |   150.14 |     150.77 |   150.79 |
|       50000 |  302.7 ms |            165,194 |   172.89 |   259.45 |   276.75 |     277.30 |   277.55 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   13.1 ms |             76,476 |     6.81 |    10.89 |    12.18 |      12.38 |    12.38 |
|        5000 |   63.0 ms |             79,384 |    34.29 |    55.00 |    59.23 |      60.12 |    60.20 |
|       10000 |  140.3 ms |             71,287 |    69.77 |   116.91 |   134.82 |     137.18 |   137.37 |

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
  • Raw Worker IPC Round-Trip      : 0.0184 ms/op
  • End-to-End Runtime Task Cost    : 0.0210 ms/op
  • Scheduler + Graph Overhead     : 0.0026 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               21,926 |       0.22 |       0.24 |       0.24 |       0.24 |
|         100 |     0.5 ms |              188,160 |       0.18 |       0.34 |       0.34 |       0.34 |
|         500 |     1.2 ms |              417,667 |       0.58 |       0.95 |       0.99 |       1.01 |
|        1000 |     2.4 ms |              415,465 |       1.03 |       1.60 |       1.68 |       1.70 |
|        5000 |    12.9 ms |              388,760 |       6.54 |       8.78 |       8.80 |       8.82 |
|       10000 |    24.5 ms |              407,591 |      12.71 |      19.40 |      19.43 |      19.44 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 98.28 MB
  • V8/JSC Heap Used             : 13.69 MB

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
| 1 CPU + 1 IO  |       2 |   29.0 ms |            344,632 |    15.02 |    21.51 |    21.92 |    22.00 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   25.8 ms |            387,072 |    10.94 |    18.70 |    19.11 |    19.13 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   19.3 ms |            518,900 |     9.63 |    15.14 |    15.52 |    15.75 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   24.9 ms |            401,330 |    12.85 |    18.48 |    20.06 |    20.11 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 62.7 ms
  • Peak Throughput Rate       : 398,975 ops/sec
  • Latency Distribution       : p50: 31.81ms | p90: 49.14ms | p99: 50.11ms | p99.9: 50.25ms | Max: 50.26ms
  • Memory (RSS)               : Baseline: 103.6 MB | Peak: 136.0 MB | Cooldown: 86.9 MB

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
|        1000 |    4.9 ms |            203,664 |     2.19 |     3.13 |     3.88 |       4.06 |     4.06 |
|        5000 |   15.9 ms |            314,559 |     6.39 |    10.50 |    11.16 |      11.17 |    11.17 |
|       10000 |   25.8 ms |            387,882 |    14.73 |    20.87 |    21.32 |      21.38 |    21.39 |
|       25000 |   68.9 ms |            363,107 |    35.02 |    50.43 |    53.28 |      53.31 |    53.32 |
|       50000 |  118.2 ms |            422,939 |    58.33 |    87.83 |    96.25 |      96.61 |    96.63 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.5 ms |            117,571 |     3.95 |     6.39 |     7.25 |       7.54 |     7.54 |
|        5000 |   38.0 ms |            131,508 |    18.68 |    31.55 |    32.37 |      32.39 |    32.39 |
|       10000 |   52.1 ms |            192,084 |    25.77 |    43.67 |    45.90 |      45.99 |    46.00 |
|       25000 |  164.6 ms |            151,842 |    87.47 |   141.74 |   150.14 |     150.77 |   150.79 |
|       50000 |  302.7 ms |            165,194 |   172.89 |   259.45 |   276.75 |     277.30 |   277.55 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   13.1 ms |             76,476 |     6.81 |    10.89 |    12.18 |      12.38 |    12.38 |
|        5000 |   63.0 ms |             79,384 |    34.29 |    55.00 |    59.23 |      60.12 |    60.20 |
|       10000 |  140.3 ms |             71,287 |    69.77 |   116.91 |   134.82 |     137.18 |   137.37 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 206.6 MB
  • Settled Cooldown RSS   : 83.8 MB (Clean GC release)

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
| Yatta     |      61,310 |     1.00x |    23% | 1.62ms | 3.35ms | 4.14ms |
| Raw Bun   |      56,722 |     0.93x |    11% | 1.53ms | 3.31ms | 3.46ms |
| Hono      |      66,056 |     1.08x |    21% | 1.47ms | 2.97ms | 3.46ms |
| Elysia    |      61,075 |     1.00x |    14% | 1.51ms | 3.21ms | 3.28ms |
| Express   |      37,415 |     0.61x |     3% | 2.66ms | 4.46ms | 5.38ms |
| Fastify   |      51,346 |     0.84x |     8% | 1.71ms | 3.09ms | 4.66ms |
| Koa       |      42,763 |     0.70x |    19% | 2.49ms | 5.86ms | 12.19ms |

  Yatta dispatch adds about -1.3µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: Yatta's own spread is 23%, so differences smaller
  than that are not resolved by this benchmark. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
