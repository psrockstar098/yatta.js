# Yatta Benchmarks

> Last run: `2026-12-28T06:44:53Z` · commit [`e087e07`](https://github.com/psrockstar098/yatta.js/commit/e087e0737a2aa6a044c9c334bd13e0d66d90460f) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 43.6 ms
  • End-to-End Runtime Task Cost    : 0.0149 ms/op
  • Peak RSS Memory        : 184.2 MB
  • RSS Heap Memory             : 70.08 MB
  • Raw Worker IPC Round-Trip      : 0.0080 ms/op
  • Scheduler + Graph Overhead     : 0.0069 ms/op
  • Settled Cooldown RSS   : 133.7 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.63 MB
  • Worker Fleet Event Loop Lag : 10.16 ms (Zero event-loop freezing ⚡)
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
| Yatta     |     119,698 |     1.00x |    22% | 0.91ms | 1.32ms | 1.60ms |
| Raw Bun   |     142,329 |     1.19x |    36% | 0.78ms | 0.89ms | 1.42ms |
| Hono      |     125,139 |     1.05x |    31% | 0.87ms | 1.27ms | 1.52ms |
| Elysia    |     136,227 |     1.14x |    18% | 0.78ms | 1.16ms | 1.58ms |
| Express   |      70,299 |     0.59x |     4% | 1.54ms | 2.36ms | 2.97ms |
| Fastify   |      90,671 |     0.76x |     4% | 1.17ms | 1.89ms | 2.42ms |
| Koa       |      72,749 |     0.61x |     6% | 1.46ms | 2.24ms | 2.82ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               21,898 |       0.23 |       0.24 |       0.24 |       0.24 |
|         100 |     0.6 ms |              172,279 |       0.24 |       0.38 |       0.44 |       0.44 |
|         500 |     1.3 ms |              377,192 |       0.52 |       0.67 |       0.70 |       0.88 |
|        1000 |     1.9 ms |              533,996 |       0.93 |       1.51 |       1.58 |       1.59 |
|        5000 |    11.5 ms |              436,568 |       6.28 |       7.81 |       8.20 |       8.23 |
|       10000 |    18.7 ms |              535,006 |       9.43 |      13.51 |      13.56 |      13.57 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.6 ms |            217,655 |     1.67 |     2.54 |     3.49 |       3.70 |     3.70 |
|        5000 |   15.1 ms |            330,395 |     7.96 |     9.19 |     9.45 |       9.48 |     9.48 |
|       10000 |   23.3 ms |            428,908 |    11.41 |    14.91 |    15.89 |      15.98 |    15.98 |
|       25000 |   42.3 ms |            591,470 |    19.59 |    28.89 |    30.62 |      30.69 |    30.70 |
|       50000 |   72.4 ms |            690,361 |    36.02 |    48.77 |    52.89 |      52.95 |    52.95 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.0 ms |            200,632 |     2.17 |     2.69 |     3.14 |       3.44 |     3.44 |
|        5000 |   14.5 ms |            345,195 |     8.65 |    11.04 |    11.13 |      11.15 |    11.16 |
|       10000 |   24.5 ms |            407,754 |    11.98 |    17.72 |    18.14 |      18.27 |    18.28 |
|       25000 |   65.2 ms |            383,396 |    34.39 |    50.63 |    52.59 |      52.80 |    52.85 |
|       50000 |  131.7 ms |            379,627 |    69.28 |   102.81 |   112.28 |     112.55 |   112.57 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   10.5 ms |             95,458 |     6.52 |     8.99 |     9.50 |       9.62 |     9.62 |
|        5000 |   39.2 ms |            127,636 |    21.13 |    32.65 |    35.22 |      35.48 |    35.50 |
|       10000 |   74.1 ms |            135,002 |    32.92 |    59.72 |    69.82 |      70.98 |    71.09 |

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
  • Raw Worker IPC Round-Trip      : 0.0080 ms/op
  • End-to-End Runtime Task Cost    : 0.0149 ms/op
  • Scheduler + Graph Overhead     : 0.0069 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               21,898 |       0.23 |       0.24 |       0.24 |       0.24 |
|         100 |     0.6 ms |              172,279 |       0.24 |       0.38 |       0.44 |       0.44 |
|         500 |     1.3 ms |              377,192 |       0.52 |       0.67 |       0.70 |       0.88 |
|        1000 |     1.9 ms |              533,996 |       0.93 |       1.51 |       1.58 |       1.59 |
|        5000 |    11.5 ms |              436,568 |       6.28 |       7.81 |       8.20 |       8.23 |
|       10000 |    18.7 ms |              535,006 |       9.43 |      13.51 |      13.56 |      13.57 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.16 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 70.08 MB
  • V8/JSC Heap Used             : 13.63 MB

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
| 1 CPU + 1 IO  |       2 |   36.3 ms |            275,701 |    17.50 |    23.27 |    24.42 |    24.55 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   24.9 ms |            401,179 |    13.04 |    18.71 |    18.86 |    18.89 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   18.1 ms |            552,357 |     8.26 |    12.90 |    13.46 |    13.63 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   16.5 ms |            604,828 |     8.10 |    11.90 |    12.02 |    12.03 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 43.6 ms
  • Peak Throughput Rate       : 573,912 ops/sec
  • Latency Distribution       : p50: 20.38ms | p90: 30.55ms | p99: 31.57ms | p99.9: 31.72ms | Max: 31.72ms
  • Memory (RSS)               : Baseline: 100.5 MB | Peak: 112.6 MB | Cooldown: 83.2 MB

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
|        1000 |    4.6 ms |            217,655 |     1.67 |     2.54 |     3.49 |       3.70 |     3.70 |
|        5000 |   15.1 ms |            330,395 |     7.96 |     9.19 |     9.45 |       9.48 |     9.48 |
|       10000 |   23.3 ms |            428,908 |    11.41 |    14.91 |    15.89 |      15.98 |    15.98 |
|       25000 |   42.3 ms |            591,470 |    19.59 |    28.89 |    30.62 |      30.69 |    30.70 |
|       50000 |   72.4 ms |            690,361 |    36.02 |    48.77 |    52.89 |      52.95 |    52.95 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.0 ms |            200,632 |     2.17 |     2.69 |     3.14 |       3.44 |     3.44 |
|        5000 |   14.5 ms |            345,195 |     8.65 |    11.04 |    11.13 |      11.15 |    11.16 |
|       10000 |   24.5 ms |            407,754 |    11.98 |    17.72 |    18.14 |      18.27 |    18.28 |
|       25000 |   65.2 ms |            383,396 |    34.39 |    50.63 |    52.59 |      52.80 |    52.85 |
|       50000 |  131.7 ms |            379,627 |    69.28 |   102.81 |   112.28 |     112.55 |   112.57 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   10.5 ms |             95,458 |     6.52 |     8.99 |     9.50 |       9.62 |     9.62 |
|        5000 |   39.2 ms |            127,636 |    21.13 |    32.65 |    35.22 |      35.48 |    35.50 |
|       10000 |   74.1 ms |            135,002 |    32.92 |    59.72 |    69.82 |      70.98 |    71.09 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 184.2 MB
  • Settled Cooldown RSS   : 133.7 MB (Clean GC release)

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
| Yatta     |     119,698 |     1.00x |    22% | 0.91ms | 1.32ms | 1.60ms |
| Raw Bun   |     142,329 |     1.19x |    36% | 0.78ms | 0.89ms | 1.42ms |
| Hono      |     125,139 |     1.05x |    31% | 0.87ms | 1.27ms | 1.52ms |
| Elysia    |     136,227 |     1.14x |    18% | 0.78ms | 1.16ms | 1.58ms |
| Express   |      70,299 |     0.59x |     4% | 1.54ms | 2.36ms | 2.97ms |
| Fastify   |      90,671 |     0.76x |     4% | 1.17ms | 1.89ms | 2.42ms |
| Koa       |      72,749 |     0.61x |     6% | 1.46ms | 2.24ms | 2.82ms |

  Yatta vs Raw Bun gap (19%) is inside run-to-run spread (Yatta 22%, Raw 36%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 36%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
