# Yatta Benchmarks

> Last run: `2026-12-19T10:39:55Z` · commit [`464c311`](https://github.com/psrockstar098/yatta.js/commit/464c311582c427ba230b7b4e063f616e369dc2e5) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 81.5 ms
  • End-to-End Runtime Task Cost    : 0.0420 ms/op
  • Peak RSS Memory        : 226.5 MB
  • RSS Heap Memory             : 80.43 MB
  • Raw Worker IPC Round-Trip      : 0.0419 ms/op
  • Scheduler + Graph Overhead     : 0.0001 ms/op
  • Settled Cooldown RSS   : 112.9 MB (Clean GC release)
  • V8/JSC Heap Used             : 8.24 MB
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
| Yatta     |      63,869 |     1.00x |    22% | 1.53ms | 2.85ms | 3.24ms |
| Raw Bun   |      71,582 |     1.12x |     9% | 1.31ms | 2.46ms | 3.27ms |
| Hono      |      65,868 |     1.03x |     6% | 1.43ms | 2.73ms | 3.16ms |
| Elysia    |      71,028 |     1.11x |    16% | 1.32ms | 2.40ms | 3.06ms |
| Express   |      29,917 |     0.47x |    11% | 3.02ms | 6.04ms | 7.01ms |
| Fastify   |      39,147 |     0.61x |     7% | 2.24ms | 4.51ms | 5.30ms |
| Koa       |      33,264 |     0.52x |     7% | 2.76ms | 5.58ms | 6.43ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.9 ms |               11,057 |       0.48 |       0.52 |       0.52 |       0.52 |
|         100 |     1.0 ms |               96,871 |       0.37 |       0.58 |       0.60 |       0.60 |
|         500 |     2.6 ms |              193,270 |       0.91 |       1.53 |       1.57 |       1.58 |
|        1000 |     3.9 ms |              258,739 |       1.90 |       2.39 |       2.43 |       2.44 |
|        5000 |    23.7 ms |              210,557 |      14.11 |      16.09 |      16.21 |      16.22 |
|       10000 |    44.1 ms |              226,650 |      23.30 |      35.94 |      36.05 |      36.08 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.3 ms |            119,841 |     4.04 |     5.53 |     6.77 |       7.10 |     7.10 |
|        5000 |   23.1 ms |            216,760 |    10.63 |    15.86 |    16.44 |      16.44 |    16.44 |
|       10000 |   37.2 ms |            269,079 |    19.66 |    29.86 |    30.23 |      30.37 |    30.38 |
|       25000 |   80.1 ms |            312,243 |    40.29 |    56.70 |    60.29 |      60.37 |    60.38 |
|       50000 |  133.4 ms |            374,792 |    69.44 |    97.37 |   101.78 |     102.28 |   102.29 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   11.1 ms |             90,447 |     5.58 |     8.48 |     9.40 |       9.48 |     9.48 |
|        5000 |   39.8 ms |            125,482 |    19.18 |    31.18 |    32.22 |      32.29 |    32.29 |
|       10000 |   84.3 ms |            118,669 |    42.13 |    68.43 |    71.15 |      71.34 |    71.35 |
|       25000 |  236.9 ms |            105,520 |   120.22 |   201.38 |   218.85 |     219.45 |   219.48 |
|       50000 |  411.1 ms |            121,639 |   220.89 |   347.44 |   369.60 |     370.83 |   370.88 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   26.2 ms |             38,187 |    13.79 |    22.80 |    24.84 |      25.20 |    25.20 |
|        5000 |  113.9 ms |             43,896 |    61.77 |    95.53 |   109.80 |     111.32 |   111.44 |
|       10000 |  197.4 ms |             50,658 |    94.80 |   170.17 |   190.62 |     193.64 |   193.93 |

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
  • Raw Worker IPC Round-Trip      : 0.0419 ms/op
  • End-to-End Runtime Task Cost    : 0.0420 ms/op
  • Scheduler + Graph Overhead     : 0.0001 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.9 ms |               11,057 |       0.48 |       0.52 |       0.52 |       0.52 |
|         100 |     1.0 ms |               96,871 |       0.37 |       0.58 |       0.60 |       0.60 |
|         500 |     2.6 ms |              193,270 |       0.91 |       1.53 |       1.57 |       1.58 |
|        1000 |     3.9 ms |              258,739 |       1.90 |       2.39 |       2.43 |       2.44 |
|        5000 |    23.7 ms |              210,557 |      14.11 |      16.09 |      16.21 |      16.22 |
|       10000 |    44.1 ms |              226,650 |      23.30 |      35.94 |      36.05 |      36.08 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.13 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 80.43 MB
  • V8/JSC Heap Used             : 8.24 MB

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
| 1 CPU + 1 IO  |       2 |   46.4 ms |            215,531 |    22.45 |    35.41 |    36.62 |    36.74 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   39.3 ms |            254,556 |    19.73 |    26.46 |    26.52 |    26.52 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   34.3 ms |            291,690 |    16.11 |    24.87 |    25.39 |    25.47 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   36.6 ms |            273,241 |    21.88 |    28.19 |    28.65 |    28.66 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 81.5 ms
  • Peak Throughput Rate       : 306,772 ops/sec
  • Latency Distribution       : p50: 37.00ms | p90: 63.97ms | p99: 65.32ms | p99.9: 65.75ms | Max: 65.77ms
  • Memory (RSS)               : Baseline: 100.5 MB | Peak: 136.0 MB | Cooldown: 105.0 MB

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
|        1000 |    8.3 ms |            119,841 |     4.04 |     5.53 |     6.77 |       7.10 |     7.10 |
|        5000 |   23.1 ms |            216,760 |    10.63 |    15.86 |    16.44 |      16.44 |    16.44 |
|       10000 |   37.2 ms |            269,079 |    19.66 |    29.86 |    30.23 |      30.37 |    30.38 |
|       25000 |   80.1 ms |            312,243 |    40.29 |    56.70 |    60.29 |      60.37 |    60.38 |
|       50000 |  133.4 ms |            374,792 |    69.44 |    97.37 |   101.78 |     102.28 |   102.29 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   11.1 ms |             90,447 |     5.58 |     8.48 |     9.40 |       9.48 |     9.48 |
|        5000 |   39.8 ms |            125,482 |    19.18 |    31.18 |    32.22 |      32.29 |    32.29 |
|       10000 |   84.3 ms |            118,669 |    42.13 |    68.43 |    71.15 |      71.34 |    71.35 |
|       25000 |  236.9 ms |            105,520 |   120.22 |   201.38 |   218.85 |     219.45 |   219.48 |
|       50000 |  411.1 ms |            121,639 |   220.89 |   347.44 |   369.60 |     370.83 |   370.88 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   26.2 ms |             38,187 |    13.79 |    22.80 |    24.84 |      25.20 |    25.20 |
|        5000 |  113.9 ms |             43,896 |    61.77 |    95.53 |   109.80 |     111.32 |   111.44 |
|       10000 |  197.4 ms |             50,658 |    94.80 |   170.17 |   190.62 |     193.64 |   193.93 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 226.5 MB
  • Settled Cooldown RSS   : 112.9 MB (Clean GC release)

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
| Yatta     |      63,869 |     1.00x |    22% | 1.53ms | 2.85ms | 3.24ms |
| Raw Bun   |      71,582 |     1.12x |     9% | 1.31ms | 2.46ms | 3.27ms |
| Hono      |      65,868 |     1.03x |     6% | 1.43ms | 2.73ms | 3.16ms |
| Elysia    |      71,028 |     1.11x |    16% | 1.32ms | 2.40ms | 3.06ms |
| Express   |      29,917 |     0.47x |    11% | 3.02ms | 6.04ms | 7.01ms |
| Fastify   |      39,147 |     0.61x |     7% | 2.24ms | 4.51ms | 5.30ms |
| Koa       |      33,264 |     0.52x |     7% | 2.76ms | 5.58ms | 6.43ms |

  Yatta vs Raw Bun gap (12%) is inside run-to-run spread (Yatta 22%, Raw 9%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 22%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
