# Yatta Benchmarks

> Last run: `2026-12-27T23:56:24Z` · commit [`2ae0dca`](https://github.com/psrockstar098/yatta.js/commit/2ae0dca750c2a1c1f8cd15567f8fada5971d3a28) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 55.4 ms
  • End-to-End Runtime Task Cost    : 0.0224 ms/op
  • Peak RSS Memory        : 180.5 MB
  • RSS Heap Memory             : 69.68 MB
  • Raw Worker IPC Round-Trip      : 0.0197 ms/op
  • Scheduler + Graph Overhead     : 0.0027 ms/op
  • Settled Cooldown RSS   : 68.0 MB (Clean GC release)
  • V8/JSC Heap Used             : 10.81 MB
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
| Yatta     |      76,822 |     1.00x |     5% | 1.40ms | 1.98ms | 2.51ms |
| Raw Bun   |      67,380 |     0.88x |    21% | 1.39ms | 3.05ms | 3.13ms |
| Hono      |      79,945 |     1.04x |     6% | 1.37ms | 1.75ms | 2.41ms |
| Elysia    |      74,522 |     0.97x |    14% | 1.30ms | 2.76ms | 3.11ms |
| Express   |      47,652 |     0.62x |    33% | 2.20ms | 3.24ms | 4.38ms |
| Fastify   |      59,414 |     0.77x |     6% | 1.79ms | 2.77ms | 3.31ms |
| Koa       |      48,305 |     0.63x |    10% | 2.11ms | 3.46ms | 4.70ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               18,307 |       0.25 |       0.28 |       0.28 |       0.28 |
|         100 |     0.4 ms |              237,375 |       0.17 |       0.34 |       0.38 |       0.38 |
|         500 |     1.3 ms |              371,282 |       0.68 |       1.02 |       1.07 |       1.09 |
|        1000 |     2.3 ms |              440,436 |       1.02 |       1.77 |       1.97 |       2.01 |
|        5000 |    13.8 ms |              362,396 |       7.35 |       9.03 |       9.12 |       9.21 |
|       10000 |    27.3 ms |              365,911 |      13.73 |      19.70 |      20.09 |      20.39 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.5 ms |            105,467 |     4.32 |     5.63 |     8.59 |       8.65 |     8.65 |
|        5000 |   19.9 ms |            251,546 |     9.21 |    11.87 |    11.98 |      12.00 |    12.00 |
|       10000 |   29.9 ms |            334,538 |    12.46 |    19.62 |    22.94 |      23.08 |    23.11 |
|       25000 |   62.2 ms |            401,723 |    30.58 |    45.81 |    48.25 |      48.33 |    48.34 |
|       50000 |  128.5 ms |            388,975 |    67.90 |   100.12 |   106.03 |     106.14 |   106.15 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.4 ms |            186,441 |     2.61 |     3.76 |     4.20 |       4.23 |     4.23 |
|        5000 |   19.8 ms |            252,562 |    10.14 |    14.57 |    14.97 |      14.98 |    14.98 |
|       10000 |   36.8 ms |            271,948 |    20.61 |    29.12 |    29.53 |      29.61 |    29.61 |
|       25000 |  101.5 ms |            246,227 |    54.96 |    84.63 |    90.07 |      90.14 |    90.14 |
|       50000 |  162.7 ms |            307,256 |    82.58 |   128.38 |   139.13 |     139.47 |   139.49 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   15.1 ms |             66,078 |     8.07 |    13.07 |    14.24 |      14.44 |    14.44 |
|        5000 |   60.1 ms |             83,201 |    31.65 |    51.85 |    56.51 |      57.42 |    57.50 |
|       10000 |  135.0 ms |             74,047 |    65.47 |   114.78 |   128.46 |     130.61 |   130.81 |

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
  • Raw Worker IPC Round-Trip      : 0.0197 ms/op
  • End-to-End Runtime Task Cost    : 0.0224 ms/op
  • Scheduler + Graph Overhead     : 0.0027 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               18,307 |       0.25 |       0.28 |       0.28 |       0.28 |
|         100 |     0.4 ms |              237,375 |       0.17 |       0.34 |       0.38 |       0.38 |
|         500 |     1.3 ms |              371,282 |       0.68 |       1.02 |       1.07 |       1.09 |
|        1000 |     2.3 ms |              440,436 |       1.02 |       1.77 |       1.97 |       2.01 |
|        5000 |    13.8 ms |              362,396 |       7.35 |       9.03 |       9.12 |       9.21 |
|       10000 |    27.3 ms |              365,911 |      13.73 |      19.70 |      20.09 |      20.39 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.68 MB
  • V8/JSC Heap Used             : 10.81 MB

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
| 1 CPU + 1 IO  |       2 |   39.8 ms |            251,509 |    20.54 |    29.55 |    30.11 |    30.31 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   23.7 ms |            422,139 |    11.92 |    16.42 |    16.73 |    16.86 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   24.6 ms |            406,509 |    13.00 |    18.06 |    18.64 |    18.75 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   23.3 ms |            429,091 |    11.67 |    17.71 |    17.82 |    17.82 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 55.4 ms
  • Peak Throughput Rate       : 451,134 ops/sec
  • Latency Distribution       : p50: 26.12ms | p90: 41.13ms | p99: 42.20ms | p99.9: 42.23ms | Max: 42.67ms
  • Memory (RSS)               : Baseline: 96.5 MB | Peak: 108.3 MB | Cooldown: 82.0 MB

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
|        1000 |    9.5 ms |            105,467 |     4.32 |     5.63 |     8.59 |       8.65 |     8.65 |
|        5000 |   19.9 ms |            251,546 |     9.21 |    11.87 |    11.98 |      12.00 |    12.00 |
|       10000 |   29.9 ms |            334,538 |    12.46 |    19.62 |    22.94 |      23.08 |    23.11 |
|       25000 |   62.2 ms |            401,723 |    30.58 |    45.81 |    48.25 |      48.33 |    48.34 |
|       50000 |  128.5 ms |            388,975 |    67.90 |   100.12 |   106.03 |     106.14 |   106.15 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.4 ms |            186,441 |     2.61 |     3.76 |     4.20 |       4.23 |     4.23 |
|        5000 |   19.8 ms |            252,562 |    10.14 |    14.57 |    14.97 |      14.98 |    14.98 |
|       10000 |   36.8 ms |            271,948 |    20.61 |    29.12 |    29.53 |      29.61 |    29.61 |
|       25000 |  101.5 ms |            246,227 |    54.96 |    84.63 |    90.07 |      90.14 |    90.14 |
|       50000 |  162.7 ms |            307,256 |    82.58 |   128.38 |   139.13 |     139.47 |   139.49 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   15.1 ms |             66,078 |     8.07 |    13.07 |    14.24 |      14.44 |    14.44 |
|        5000 |   60.1 ms |             83,201 |    31.65 |    51.85 |    56.51 |      57.42 |    57.50 |
|       10000 |  135.0 ms |             74,047 |    65.47 |   114.78 |   128.46 |     130.61 |   130.81 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 180.5 MB
  • Settled Cooldown RSS   : 68.0 MB (Clean GC release)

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
| Yatta     |      76,822 |     1.00x |     5% | 1.40ms | 1.98ms | 2.51ms |
| Raw Bun   |      67,380 |     0.88x |    21% | 1.39ms | 3.05ms | 3.13ms |
| Hono      |      79,945 |     1.04x |     6% | 1.37ms | 1.75ms | 2.41ms |
| Elysia    |      74,522 |     0.97x |    14% | 1.30ms | 2.76ms | 3.11ms |
| Express   |      47,652 |     0.62x |    33% | 2.20ms | 3.24ms | 4.38ms |
| Fastify   |      59,414 |     0.77x |     6% | 1.79ms | 2.77ms | 3.31ms |
| Koa       |      48,305 |     0.63x |    10% | 2.11ms | 3.46ms | 4.70ms |

  Yatta vs Raw Bun gap (12%) is inside run-to-run spread (Yatta 5%, Raw 21%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 33%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
