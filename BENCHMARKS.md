# Yatta Benchmarks

> Last run: `2026-12-14T11:21:35Z` · commit [`c200cfb`](https://github.com/psrockstar098/yatta.js/commit/c200cfb29108c3fac44e822c4cc1c12aba6adc02) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 99.1 ms
  • End-to-End Runtime Task Cost    : 0.0231 ms/op
  • Peak RSS Memory        : 145.1 MB
  • RSS Heap Memory             : 93.42 MB
  • Raw Worker IPC Round-Trip      : 0.0240 ms/op
  • Scheduler + Graph Overhead     : -0.0009 ms/op
  • Settled Cooldown RSS   : 78.9 MB (Clean GC release)
  • V8/JSC Heap Used             : 8.22 MB
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)
```

## Framework comparison

Head-to-head HTTP throughput: one `GET /json` route per framework,
20,000 requests at 100 concurrent connections (keep-alive).
Each framework is measured in its own process, three times, and the median is
reported. `Spread` is how far apart a framework's own runs were — if two
frameworks are within each other's spread, the data does not separate them.

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      56,599 |     1.00x |     7% | 1.74ms | 3.46ms | 4.09ms |
| Raw Bun   |      47,270 |     0.84x |    11% | 1.89ms | 3.89ms | 4.05ms |
| Hono      |      51,224 |     0.91x |     9% | 1.81ms | 3.84ms | 3.91ms |
| Elysia    |      53,724 |     0.95x |    15% | 1.62ms | 3.50ms | 3.95ms |
| Express   |      27,210 |     0.48x |    10% | 3.56ms | 6.13ms | 7.01ms |
| Fastify   |      36,215 |     0.64x |    11% | 2.87ms | 4.73ms | 6.12ms |
| Koa       |      28,687 |     0.51x |    14% | 2.67ms | 5.73ms | 7.18ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,124 |       0.28 |       0.41 |       0.41 |       0.41 |
|         100 |     0.7 ms |              134,588 |       0.32 |       0.48 |       0.48 |       0.48 |
|         500 |     2.0 ms |              250,456 |       1.16 |       1.55 |       1.61 |       1.69 |
|        1000 |     3.9 ms |              259,643 |       2.01 |       2.71 |       2.80 |       2.81 |
|        5000 |    20.9 ms |              239,081 |      11.59 |      15.18 |      15.43 |      15.56 |
|       10000 |    36.3 ms |              275,624 |      20.88 |      29.18 |      29.59 |      29.69 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.0 ms |            142,385 |     3.29 |     4.89 |     6.05 |       6.16 |     6.16 |
|        5000 |   19.8 ms |            252,601 |     8.97 |    13.60 |    13.97 |      13.98 |    13.98 |
|       10000 |   38.2 ms |            261,623 |    17.55 |    27.49 |    28.03 |      28.12 |    28.12 |
|       25000 |   81.5 ms |            306,824 |    37.19 |    60.56 |    63.95 |      63.97 |    63.98 |
|       50000 |  151.5 ms |            330,132 |    73.02 |   119.80 |   129.21 |     129.44 |   129.45 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.1 ms |            109,923 |     4.73 |     7.04 |     7.99 |       8.25 |     8.25 |
|        5000 |   28.5 ms |            175,651 |    14.13 |    22.31 |    23.07 |      23.11 |    23.11 |
|       10000 |   64.5 ms |            155,060 |    30.82 |    53.14 |    54.78 |      54.83 |    54.84 |
|       25000 |  183.5 ms |            136,272 |    92.53 |   156.53 |   165.70 |     166.18 |   166.19 |
|       50000 |  380.7 ms |            131,321 |   204.48 |   322.97 |   345.12 |     346.01 |   346.07 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   27.7 ms |             36,161 |    17.29 |    24.23 |    26.08 |      26.28 |    26.28 |
|        5000 |   69.9 ms |             71,579 |    35.96 |    60.39 |    66.96 |      68.05 |    68.15 |
|       10000 |  161.0 ms |             62,105 |    74.22 |   138.01 |   154.14 |     156.26 |   156.47 |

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
  • Raw Worker IPC Round-Trip      : 0.0240 ms/op
  • End-to-End Runtime Task Cost    : 0.0231 ms/op
  • Scheduler + Graph Overhead     : -0.0009 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,124 |       0.28 |       0.41 |       0.41 |       0.41 |
|         100 |     0.7 ms |              134,588 |       0.32 |       0.48 |       0.48 |       0.48 |
|         500 |     2.0 ms |              250,456 |       1.16 |       1.55 |       1.61 |       1.69 |
|        1000 |     3.9 ms |              259,643 |       2.01 |       2.71 |       2.80 |       2.81 |
|        5000 |    20.9 ms |              239,081 |      11.59 |      15.18 |      15.43 |      15.56 |
|       10000 |    36.3 ms |              275,624 |      20.88 |      29.18 |      29.59 |      29.69 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 93.42 MB
  • V8/JSC Heap Used             : 8.22 MB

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
| 1 CPU + 1 IO  |       2 |   42.0 ms |            238,361 |    19.40 |    29.22 |    30.47 |    30.84 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   46.5 ms |            215,241 |    25.66 |    36.42 |    36.66 |    36.69 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   44.3 ms |            225,592 |    20.48 |    36.24 |    36.86 |    37.11 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   38.9 ms |            256,832 |    19.68 |    27.80 |    28.04 |    28.29 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 99.1 ms
  • Peak Throughput Rate       : 252,161 ops/sec
  • Latency Distribution       : p50: 49.22ms | p90: 78.19ms | p99: 79.23ms | p99.9: 79.27ms | Max: 79.33ms
  • Memory (RSS)               : Baseline: 100.0 MB | Peak: 129.3 MB | Cooldown: 102.9 MB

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
|        1000 |    7.0 ms |            142,385 |     3.29 |     4.89 |     6.05 |       6.16 |     6.16 |
|        5000 |   19.8 ms |            252,601 |     8.97 |    13.60 |    13.97 |      13.98 |    13.98 |
|       10000 |   38.2 ms |            261,623 |    17.55 |    27.49 |    28.03 |      28.12 |    28.12 |
|       25000 |   81.5 ms |            306,824 |    37.19 |    60.56 |    63.95 |      63.97 |    63.98 |
|       50000 |  151.5 ms |            330,132 |    73.02 |   119.80 |   129.21 |     129.44 |   129.45 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.1 ms |            109,923 |     4.73 |     7.04 |     7.99 |       8.25 |     8.25 |
|        5000 |   28.5 ms |            175,651 |    14.13 |    22.31 |    23.07 |      23.11 |    23.11 |
|       10000 |   64.5 ms |            155,060 |    30.82 |    53.14 |    54.78 |      54.83 |    54.84 |
|       25000 |  183.5 ms |            136,272 |    92.53 |   156.53 |   165.70 |     166.18 |   166.19 |
|       50000 |  380.7 ms |            131,321 |   204.48 |   322.97 |   345.12 |     346.01 |   346.07 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   27.7 ms |             36,161 |    17.29 |    24.23 |    26.08 |      26.28 |    26.28 |
|        5000 |   69.9 ms |             71,579 |    35.96 |    60.39 |    66.96 |      68.05 |    68.15 |
|       10000 |  161.0 ms |             62,105 |    74.22 |   138.01 |   154.14 |     156.26 |   156.47 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 145.1 MB
  • Settled Cooldown RSS   : 78.9 MB (Clean GC release)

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
| Yatta     |      56,599 |     1.00x |     7% | 1.74ms | 3.46ms | 4.09ms |
| Raw Bun   |      47,270 |     0.84x |    11% | 1.89ms | 3.89ms | 4.05ms |
| Hono      |      51,224 |     0.91x |     9% | 1.81ms | 3.84ms | 3.91ms |
| Elysia    |      53,724 |     0.95x |    15% | 1.62ms | 3.50ms | 3.95ms |
| Express   |      27,210 |     0.48x |    10% | 3.56ms | 6.13ms | 7.01ms |
| Fastify   |      36,215 |     0.64x |    11% | 2.87ms | 4.73ms | 6.12ms |
| Koa       |      28,687 |     0.51x |    14% | 2.67ms | 5.73ms | 7.18ms |

  Yatta dispatch adds about -3.5µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
