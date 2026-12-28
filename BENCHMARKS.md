# Yatta Benchmarks

> Last run: `2026-12-28T04:23:16Z` · commit [`d2a1dfe`](https://github.com/psrockstar098/yatta.js/commit/d2a1dfe3afbb98d9abba75c811df1a60a1f7e13c) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 43.0 ms
  • End-to-End Runtime Task Cost    : 0.0224 ms/op
  • Peak RSS Memory        : 152.0 MB
  • RSS Heap Memory             : 65.70 MB
  • Raw Worker IPC Round-Trip      : 0.0231 ms/op
  • Scheduler + Graph Overhead     : -0.0007 ms/op
  • Settled Cooldown RSS   : 116.1 MB (Clean GC release)
  • V8/JSC Heap Used             : 9.01 MB
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      99,124 |     1.00x |    14% | 1.06ms | 1.56ms | 1.94ms |
| Raw Bun   |     131,822 |     1.33x |    31% | 0.82ms | 1.09ms | 1.60ms |
| Hono      |     109,438 |     1.10x |    33% | 0.96ms | 1.48ms | 1.97ms |
| Elysia    |     126,148 |     1.27x |    35% | 0.84ms | 1.28ms | 1.59ms |
| Express   |      52,438 |     0.53x |     9% | 2.01ms | 3.04ms | 3.79ms |
| Fastify   |      74,872 |     0.76x |     8% | 1.40ms | 2.30ms | 2.70ms |
| Koa       |      54,089 |     0.55x |     1% | 1.91ms | 2.96ms | 3.72ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,117 |       0.33 |       0.35 |       0.35 |       0.35 |
|         100 |     0.6 ms |              167,251 |       0.21 |       0.31 |       0.33 |       0.33 |
|         500 |     1.3 ms |              373,486 |       0.59 |       1.10 |       1.16 |       1.21 |
|        1000 |     2.1 ms |              477,829 |       0.98 |       1.65 |       1.74 |       1.78 |
|        5000 |    12.9 ms |              388,945 |       7.56 |       9.09 |       9.27 |       9.30 |
|       10000 |    22.6 ms |              443,274 |      11.78 |      15.86 |      16.48 |      17.04 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.0 ms |            166,021 |     3.04 |     4.23 |     4.95 |       5.24 |     5.24 |
|        5000 |   18.6 ms |            268,249 |    11.13 |    11.85 |    12.63 |      12.69 |    12.70 |
|       10000 |   27.2 ms |            367,381 |    12.87 |    20.45 |    20.88 |      20.92 |    20.92 |
|       25000 |   48.5 ms |            515,994 |    23.61 |    31.86 |    33.36 |      33.67 |    33.70 |
|       50000 |   80.2 ms |            623,825 |    41.27 |    56.43 |    58.72 |      58.77 |    58.79 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.9 ms |            169,408 |     2.44 |     3.60 |     3.78 |       3.82 |     3.82 |
|        5000 |   10.8 ms |            463,977 |     5.32 |     7.97 |     8.29 |       8.39 |     8.39 |
|       10000 |   27.5 ms |            363,583 |    15.32 |    22.20 |    22.50 |      22.52 |    22.52 |
|       25000 |   68.8 ms |            363,571 |    32.08 |    55.78 |    59.11 |      59.18 |    59.18 |
|       50000 |  148.4 ms |            336,922 |    76.71 |   118.11 |   124.82 |     124.90 |   124.94 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   19.5 ms |             51,200 |    10.77 |    16.39 |    18.24 |      18.65 |    18.65 |
|        5000 |   79.5 ms |             62,874 |    39.04 |    65.63 |    76.16 |      77.14 |    77.22 |
|       10000 |  164.2 ms |             60,914 |    82.38 |   144.50 |   158.64 |     160.01 |   160.21 |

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
  • Raw Worker IPC Round-Trip      : 0.0231 ms/op
  • End-to-End Runtime Task Cost    : 0.0224 ms/op
  • Scheduler + Graph Overhead     : -0.0007 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,117 |       0.33 |       0.35 |       0.35 |       0.35 |
|         100 |     0.6 ms |              167,251 |       0.21 |       0.31 |       0.33 |       0.33 |
|         500 |     1.3 ms |              373,486 |       0.59 |       1.10 |       1.16 |       1.21 |
|        1000 |     2.1 ms |              477,829 |       0.98 |       1.65 |       1.74 |       1.78 |
|        5000 |    12.9 ms |              388,945 |       7.56 |       9.09 |       9.27 |       9.30 |
|       10000 |    22.6 ms |              443,274 |      11.78 |      15.86 |      16.48 |      17.04 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 65.70 MB
  • V8/JSC Heap Used             : 9.01 MB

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
| 1 CPU + 1 IO  |       2 |   41.2 ms |            242,793 |    19.51 |    29.90 |    29.93 |    30.97 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   32.4 ms |            308,350 |    18.72 |    25.73 |    26.11 |    26.21 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   19.3 ms |            519,107 |    10.43 |    13.21 |    13.51 |    13.53 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   17.5 ms |            571,857 |     8.00 |    11.61 |    11.66 |    11.66 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 43.0 ms
  • Peak Throughput Rate       : 580,729 ops/sec
  • Latency Distribution       : p50: 21.24ms | p90: 29.75ms | p99: 30.47ms | p99.9: 30.81ms | Max: 30.86ms
  • Memory (RSS)               : Baseline: 100.4 MB | Peak: 108.5 MB | Cooldown: 73.8 MB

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
|        1000 |    6.0 ms |            166,021 |     3.04 |     4.23 |     4.95 |       5.24 |     5.24 |
|        5000 |   18.6 ms |            268,249 |    11.13 |    11.85 |    12.63 |      12.69 |    12.70 |
|       10000 |   27.2 ms |            367,381 |    12.87 |    20.45 |    20.88 |      20.92 |    20.92 |
|       25000 |   48.5 ms |            515,994 |    23.61 |    31.86 |    33.36 |      33.67 |    33.70 |
|       50000 |   80.2 ms |            623,825 |    41.27 |    56.43 |    58.72 |      58.77 |    58.79 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.9 ms |            169,408 |     2.44 |     3.60 |     3.78 |       3.82 |     3.82 |
|        5000 |   10.8 ms |            463,977 |     5.32 |     7.97 |     8.29 |       8.39 |     8.39 |
|       10000 |   27.5 ms |            363,583 |    15.32 |    22.20 |    22.50 |      22.52 |    22.52 |
|       25000 |   68.8 ms |            363,571 |    32.08 |    55.78 |    59.11 |      59.18 |    59.18 |
|       50000 |  148.4 ms |            336,922 |    76.71 |   118.11 |   124.82 |     124.90 |   124.94 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   19.5 ms |             51,200 |    10.77 |    16.39 |    18.24 |      18.65 |    18.65 |
|        5000 |   79.5 ms |             62,874 |    39.04 |    65.63 |    76.16 |      77.14 |    77.22 |
|       10000 |  164.2 ms |             60,914 |    82.38 |   144.50 |   158.64 |     160.01 |   160.21 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 152.0 MB
  • Settled Cooldown RSS   : 116.1 MB (Clean GC release)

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
| Yatta     |      99,124 |     1.00x |    14% | 1.06ms | 1.56ms | 1.94ms |
| Raw Bun   |     131,822 |     1.33x |    31% | 0.82ms | 1.09ms | 1.60ms |
| Hono      |     109,438 |     1.10x |    33% | 0.96ms | 1.48ms | 1.97ms |
| Elysia    |     126,148 |     1.27x |    35% | 0.84ms | 1.28ms | 1.59ms |
| Express   |      52,438 |     0.53x |     9% | 2.01ms | 3.04ms | 3.79ms |
| Fastify   |      74,872 |     0.76x |     8% | 1.40ms | 2.30ms | 2.70ms |
| Koa       |      54,089 |     0.55x |     1% | 1.91ms | 2.96ms | 3.72ms |

  Yatta dispatch adds about 2.5µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 35%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
