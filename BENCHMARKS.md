# Yatta Benchmarks

> Last run: `2026-12-28T23:20:42Z` · commit [`c41026a`](https://github.com/psrockstar098/yatta.js/commit/c41026aee146c16e549991d6d1f7e8851156c939) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 43.5 ms
  • End-to-End Runtime Task Cost    : 0.0081 ms/op
  • Peak RSS Memory        : 171.0 MB
  • RSS Heap Memory             : 70.05 MB
  • Raw Worker IPC Round-Trip      : 0.0089 ms/op
  • Scheduler + Graph Overhead     : -0.0008 ms/op
  • Settled Cooldown RSS   : 58.2 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.65 MB
  • Worker Fleet Event Loop Lag : 10.26 ms (Zero event-loop freezing ⚡)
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
| Yatta     |     119,546 |     1.00x |     2% | 0.92ms | 1.31ms | 1.60ms |
| Raw Bun   |     140,435 |     1.17x |    20% | 0.78ms | 1.02ms | 1.45ms |
| Hono      |     124,282 |     1.04x |    29% | 0.87ms | 1.28ms | 1.48ms |
| Elysia    |     135,415 |     1.13x |    32% | 0.80ms | 1.14ms | 1.57ms |
| Express   |      67,258 |     0.56x |     4% | 1.57ms | 2.49ms | 3.19ms |
| Fastify   |      86,543 |     0.72x |     5% | 1.22ms | 2.05ms | 2.53ms |
| Koa       |      69,706 |     0.58x |     9% | 1.50ms | 2.39ms | 2.97ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               20,008 |       0.25 |       0.26 |       0.26 |       0.26 |
|         100 |     0.3 ms |              311,880 |       0.14 |       0.25 |       0.27 |       0.27 |
|         500 |     1.0 ms |              481,882 |       0.53 |       0.83 |       0.90 |       0.91 |
|        1000 |     2.5 ms |              400,954 |       1.49 |       2.10 |       2.14 |       2.16 |
|        5000 |    11.7 ms |              426,485 |       6.95 |       8.23 |       8.35 |       8.39 |
|       10000 |    19.1 ms |              523,664 |       9.85 |      13.78 |      13.83 |      14.03 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.8 ms |            172,270 |     3.51 |     4.32 |     4.96 |       5.20 |     5.20 |
|        5000 |   15.1 ms |            331,377 |     8.20 |    10.05 |    10.48 |      10.54 |    10.54 |
|       10000 |   27.6 ms |            361,704 |    13.34 |    17.84 |    18.99 |      19.02 |    19.02 |
|       25000 |   42.9 ms |            582,979 |    23.28 |    28.62 |    30.27 |      30.31 |    30.32 |
|       50000 |   69.4 ms |            720,156 |    36.45 |    45.90 |    47.73 |      47.81 |    47.84 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.1 ms |            244,484 |     1.92 |     2.82 |     3.20 |       3.24 |     3.24 |
|        5000 |   11.8 ms |            423,932 |     5.77 |     8.29 |     8.34 |       8.35 |     8.35 |
|       10000 |   25.2 ms |            397,145 |    14.35 |    20.10 |    20.66 |      20.67 |    20.67 |
|       25000 |   67.0 ms |            372,948 |    35.32 |    54.78 |    57.36 |      57.78 |    57.80 |
|       50000 |  139.3 ms |            358,820 |    69.35 |   113.28 |   120.44 |     120.56 |   120.59 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.3 ms |            108,032 |     5.40 |     7.88 |     8.50 |       8.61 |     8.61 |
|        5000 |   35.0 ms |            142,984 |    18.22 |    29.40 |    32.00 |      32.58 |    32.73 |
|       10000 |   79.8 ms |            125,311 |    33.18 |    60.16 |    75.37 |      77.11 |    77.26 |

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
  • Raw Worker IPC Round-Trip      : 0.0089 ms/op
  • End-to-End Runtime Task Cost    : 0.0081 ms/op
  • Scheduler + Graph Overhead     : -0.0008 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               20,008 |       0.25 |       0.26 |       0.26 |       0.26 |
|         100 |     0.3 ms |              311,880 |       0.14 |       0.25 |       0.27 |       0.27 |
|         500 |     1.0 ms |              481,882 |       0.53 |       0.83 |       0.90 |       0.91 |
|        1000 |     2.5 ms |              400,954 |       1.49 |       2.10 |       2.14 |       2.16 |
|        5000 |    11.7 ms |              426,485 |       6.95 |       8.23 |       8.35 |       8.39 |
|       10000 |    19.1 ms |              523,664 |       9.85 |      13.78 |      13.83 |      14.03 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.26 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 70.05 MB
  • V8/JSC Heap Used             : 13.65 MB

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
| 1 CPU + 1 IO  |       2 |   34.6 ms |            288,683 |    16.00 |    24.01 |    27.01 |    27.02 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   24.5 ms |            408,491 |    14.31 |    17.14 |    17.37 |    17.44 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   18.8 ms |            532,257 |     7.62 |    13.28 |    13.56 |    13.64 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   17.5 ms |            572,697 |     8.52 |    12.96 |    13.01 |    13.02 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 43.5 ms
  • Peak Throughput Rate       : 574,986 ops/sec
  • Latency Distribution       : p50: 20.65ms | p90: 31.21ms | p99: 31.85ms | p99.9: 31.88ms | Max: 31.88ms
  • Memory (RSS)               : Baseline: 95.6 MB | Peak: 112.3 MB | Cooldown: 85.3 MB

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
|        1000 |    5.8 ms |            172,270 |     3.51 |     4.32 |     4.96 |       5.20 |     5.20 |
|        5000 |   15.1 ms |            331,377 |     8.20 |    10.05 |    10.48 |      10.54 |    10.54 |
|       10000 |   27.6 ms |            361,704 |    13.34 |    17.84 |    18.99 |      19.02 |    19.02 |
|       25000 |   42.9 ms |            582,979 |    23.28 |    28.62 |    30.27 |      30.31 |    30.32 |
|       50000 |   69.4 ms |            720,156 |    36.45 |    45.90 |    47.73 |      47.81 |    47.84 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.1 ms |            244,484 |     1.92 |     2.82 |     3.20 |       3.24 |     3.24 |
|        5000 |   11.8 ms |            423,932 |     5.77 |     8.29 |     8.34 |       8.35 |     8.35 |
|       10000 |   25.2 ms |            397,145 |    14.35 |    20.10 |    20.66 |      20.67 |    20.67 |
|       25000 |   67.0 ms |            372,948 |    35.32 |    54.78 |    57.36 |      57.78 |    57.80 |
|       50000 |  139.3 ms |            358,820 |    69.35 |   113.28 |   120.44 |     120.56 |   120.59 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.3 ms |            108,032 |     5.40 |     7.88 |     8.50 |       8.61 |     8.61 |
|        5000 |   35.0 ms |            142,984 |    18.22 |    29.40 |    32.00 |      32.58 |    32.73 |
|       10000 |   79.8 ms |            125,311 |    33.18 |    60.16 |    75.37 |      77.11 |    77.26 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 171.0 MB
  • Settled Cooldown RSS   : 58.2 MB (Clean GC release)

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
| Yatta     |     119,546 |     1.00x |     2% | 0.92ms | 1.31ms | 1.60ms |
| Raw Bun   |     140,435 |     1.17x |    20% | 0.78ms | 1.02ms | 1.45ms |
| Hono      |     124,282 |     1.04x |    29% | 0.87ms | 1.28ms | 1.48ms |
| Elysia    |     135,415 |     1.13x |    32% | 0.80ms | 1.14ms | 1.57ms |
| Express   |      67,258 |     0.56x |     4% | 1.57ms | 2.49ms | 3.19ms |
| Fastify   |      86,543 |     0.72x |     5% | 1.22ms | 2.05ms | 2.53ms |
| Koa       |      69,706 |     0.58x |     9% | 1.50ms | 2.39ms | 2.97ms |

  Yatta vs Raw Bun gap (17%) is inside run-to-run spread (Yatta 2%, Raw 20%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 32%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
