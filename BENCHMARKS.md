# Yatta Benchmarks

> Last run: `2026-12-28T05:00:00Z` · commit [`fbf3f89`](https://github.com/psrockstar098/yatta.js/commit/fbf3f893009aaffd06d2c706c7f273f561ded355) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 53.2 ms
  • End-to-End Runtime Task Cost    : 0.0287 ms/op
  • Peak RSS Memory        : 130.6 MB
  • RSS Heap Memory             : 69.83 MB
  • Raw Worker IPC Round-Trip      : 0.0101 ms/op
  • Scheduler + Graph Overhead     : 0.0186 ms/op
  • Settled Cooldown RSS   : 58.1 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.82 MB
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
| Yatta     |      91,035 |     1.00x |     6% | 1.23ms | 1.64ms | 2.09ms |
| Raw Bun   |     110,058 |     1.21x |    12% | 1.01ms | 1.26ms | 1.89ms |
| Hono      |      97,140 |     1.07x |     3% | 1.14ms | 1.51ms | 2.10ms |
| Elysia    |     107,154 |     1.18x |    11% | 1.01ms | 1.46ms | 1.92ms |
| Express   |      47,786 |     0.52x |    11% | 2.12ms | 3.57ms | 4.54ms |
| Fastify   |      64,219 |     0.71x |    10% | 1.63ms | 2.64ms | 3.16ms |
| Koa       |      48,491 |     0.53x |     8% | 2.10ms | 3.53ms | 4.40ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,016 |       0.26 |       0.28 |       0.28 |       0.28 |
|         100 |     0.9 ms |              114,286 |       0.36 |       0.58 |       0.60 |       0.60 |
|         500 |     3.3 ms |              152,678 |       1.68 |       2.86 |       2.95 |       2.97 |
|        1000 |     4.3 ms |              231,272 |       1.87 |       2.58 |       2.76 |       2.77 |
|        5000 |    16.3 ms |              306,085 |      10.27 |      11.57 |      11.68 |      11.72 |
|       10000 |    37.3 ms |              267,925 |      16.62 |      28.70 |      30.40 |      30.62 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.5 ms |            154,141 |     2.38 |     3.06 |     3.85 |       3.96 |     3.96 |
|        5000 |   16.7 ms |            299,235 |     8.23 |     9.65 |     9.80 |       9.80 |     9.80 |
|       10000 |   29.9 ms |            334,148 |    14.55 |    19.58 |    20.01 |      20.06 |    20.08 |
|       25000 |   50.4 ms |            495,595 |    25.86 |    31.96 |    32.44 |      32.48 |    32.48 |
|       50000 |   83.2 ms |            600,763 |    40.04 |    55.43 |    58.52 |      58.58 |    58.58 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.9 ms |            168,955 |     2.32 |     3.51 |     4.79 |       5.14 |     5.14 |
|        5000 |   17.2 ms |            290,258 |     8.33 |    12.49 |    12.87 |      12.87 |    12.87 |
|       10000 |   35.3 ms |            283,495 |    18.58 |    27.48 |    27.91 |      27.94 |    27.94 |
|       25000 |   87.4 ms |            286,186 |    42.48 |    67.52 |    70.64 |      70.65 |    70.65 |
|       50000 |  164.0 ms |            304,885 |    77.63 |   127.56 |   138.36 |     138.69 |   138.71 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   20.8 ms |             48,141 |    10.75 |    17.90 |    19.70 |      20.00 |    20.00 |
|        5000 |   79.4 ms |             62,946 |    41.86 |    69.37 |    75.80 |      76.96 |    77.06 |
|       10000 |  173.5 ms |             57,626 |    87.01 |   155.40 |   168.38 |     170.20 |   170.38 |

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
  • Raw Worker IPC Round-Trip      : 0.0101 ms/op
  • End-to-End Runtime Task Cost    : 0.0287 ms/op
  • Scheduler + Graph Overhead     : 0.0186 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,016 |       0.26 |       0.28 |       0.28 |       0.28 |
|         100 |     0.9 ms |              114,286 |       0.36 |       0.58 |       0.60 |       0.60 |
|         500 |     3.3 ms |              152,678 |       1.68 |       2.86 |       2.95 |       2.97 |
|        1000 |     4.3 ms |              231,272 |       1.87 |       2.58 |       2.76 |       2.77 |
|        5000 |    16.3 ms |              306,085 |      10.27 |      11.57 |      11.68 |      11.72 |
|       10000 |    37.3 ms |              267,925 |      16.62 |      28.70 |      30.40 |      30.62 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.14 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.83 MB
  • V8/JSC Heap Used             : 13.82 MB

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
| 1 CPU + 1 IO  |       2 |   39.9 ms |            250,856 |    19.75 |    30.98 |    31.15 |    31.22 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   27.5 ms |            363,524 |    15.34 |    19.45 |    20.20 |    20.22 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   23.6 ms |            424,414 |    11.44 |    17.44 |    17.56 |    17.86 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   19.6 ms |            511,477 |    10.15 |    14.39 |    15.22 |    15.33 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 53.2 ms
  • Peak Throughput Rate       : 470,248 ops/sec
  • Latency Distribution       : p50: 25.35ms | p90: 39.60ms | p99: 40.47ms | p99.9: 40.78ms | Max: 40.81ms
  • Memory (RSS)               : Baseline: 95.5 MB | Peak: 108.6 MB | Cooldown: 81.4 MB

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
|        1000 |    6.5 ms |            154,141 |     2.38 |     3.06 |     3.85 |       3.96 |     3.96 |
|        5000 |   16.7 ms |            299,235 |     8.23 |     9.65 |     9.80 |       9.80 |     9.80 |
|       10000 |   29.9 ms |            334,148 |    14.55 |    19.58 |    20.01 |      20.06 |    20.08 |
|       25000 |   50.4 ms |            495,595 |    25.86 |    31.96 |    32.44 |      32.48 |    32.48 |
|       50000 |   83.2 ms |            600,763 |    40.04 |    55.43 |    58.52 |      58.58 |    58.58 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.9 ms |            168,955 |     2.32 |     3.51 |     4.79 |       5.14 |     5.14 |
|        5000 |   17.2 ms |            290,258 |     8.33 |    12.49 |    12.87 |      12.87 |    12.87 |
|       10000 |   35.3 ms |            283,495 |    18.58 |    27.48 |    27.91 |      27.94 |    27.94 |
|       25000 |   87.4 ms |            286,186 |    42.48 |    67.52 |    70.64 |      70.65 |    70.65 |
|       50000 |  164.0 ms |            304,885 |    77.63 |   127.56 |   138.36 |     138.69 |   138.71 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   20.8 ms |             48,141 |    10.75 |    17.90 |    19.70 |      20.00 |    20.00 |
|        5000 |   79.4 ms |             62,946 |    41.86 |    69.37 |    75.80 |      76.96 |    77.06 |
|       10000 |  173.5 ms |             57,626 |    87.01 |   155.40 |   168.38 |     170.20 |   170.38 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 130.6 MB
  • Settled Cooldown RSS   : 58.1 MB (Clean GC release)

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
| Yatta     |      91,035 |     1.00x |     6% | 1.23ms | 1.64ms | 2.09ms |
| Raw Bun   |     110,058 |     1.21x |    12% | 1.01ms | 1.26ms | 1.89ms |
| Hono      |      97,140 |     1.07x |     3% | 1.14ms | 1.51ms | 2.10ms |
| Elysia    |     107,154 |     1.18x |    11% | 1.01ms | 1.46ms | 1.92ms |
| Express   |      47,786 |     0.52x |    11% | 2.12ms | 3.57ms | 4.54ms |
| Fastify   |      64,219 |     0.71x |    10% | 1.63ms | 2.64ms | 3.16ms |
| Koa       |      48,491 |     0.53x |     8% | 2.10ms | 3.53ms | 4.40ms |

  Yatta dispatch adds about 1.9µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
