# Yatta Benchmarks

> Last run: `2026-12-19T11:10:49Z` · commit [`196712d`](https://github.com/psrockstar098/yatta.js/commit/196712d324efccb16d2bd4807880245c216b0cc0) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 113.1 ms
  • End-to-End Runtime Task Cost    : 0.0428 ms/op
  • Peak RSS Memory        : 141.4 MB
  • RSS Heap Memory             : 79.14 MB
  • Raw Worker IPC Round-Trip      : 0.0314 ms/op
  • Scheduler + Graph Overhead     : 0.0114 ms/op
  • Settled Cooldown RSS   : 95.8 MB (Clean GC release)
  • V8/JSC Heap Used             : 1.23 MB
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
| Yatta     |      45,922 |     1.00x |    24% | 1.98ms | 3.56ms | 4.13ms |
| Raw Bun   |      48,782 |     1.06x |     2% | 1.82ms | 3.87ms | 4.80ms |
| Hono      |      50,163 |     1.09x |    13% | 1.90ms | 3.33ms | 3.88ms |
| Elysia    |      50,271 |     1.09x |    27% | 1.79ms | 3.74ms | 4.79ms |
| Express   |      18,200 |     0.40x |     7% | 5.07ms | 9.06ms | 10.01ms |
| Fastify   |      26,576 |     0.58x |    11% | 3.32ms | 6.76ms | 7.60ms |
| Koa       |      18,453 |     0.40x |     8% | 4.74ms | 8.77ms | 9.45ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,945 |       0.36 |       0.39 |       0.39 |       0.39 |
|         100 |     1.1 ms |               89,400 |       0.30 |       0.71 |       0.72 |       0.72 |
|         500 |     2.1 ms |              239,560 |       1.07 |       1.65 |       1.73 |       1.76 |
|        1000 |     3.9 ms |              256,661 |       2.12 |       3.13 |       3.27 |       3.31 |
|        5000 |    26.7 ms |              187,486 |      13.03 |      18.40 |      18.42 |      18.43 |
|       10000 |    53.6 ms |              186,665 |      30.64 |      43.34 |      43.76 |      43.78 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.6 ms |            115,916 |     4.00 |     5.70 |     6.64 |       6.76 |     6.76 |
|        5000 |   23.2 ms |            215,405 |    10.15 |    14.83 |    16.00 |      16.01 |    16.01 |
|       10000 |   39.9 ms |            250,416 |    20.18 |    31.69 |    32.14 |      32.22 |    32.24 |
|       25000 |   96.7 ms |            258,498 |    49.15 |    72.01 |    74.12 |      74.45 |    74.47 |
|       50000 |  187.2 ms |            267,148 |    91.11 |   143.83 |   153.51 |     154.00 |   154.00 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.5 ms |             79,799 |     5.81 |     9.45 |    11.17 |      11.36 |    11.36 |
|        5000 |   37.1 ms |            134,641 |    18.75 |    28.90 |    29.36 |      29.38 |    29.39 |
|       10000 |   86.9 ms |            115,119 |    40.65 |    71.86 |    76.64 |      76.78 |    76.79 |
|       25000 |  239.4 ms |            104,443 |   122.20 |   207.35 |   217.79 |     218.19 |   218.22 |
|       50000 |  478.2 ms |            104,565 |   239.53 |   406.17 |   442.33 |     443.33 |   443.49 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   25.5 ms |             39,186 |    13.85 |    21.68 |    24.12 |      24.49 |    24.49 |
|        5000 |   99.7 ms |             50,137 |    48.87 |    86.34 |    95.69 |      97.25 |    97.38 |
|       10000 |  206.8 ms |             48,363 |    96.11 |   179.78 |   198.70 |     200.43 |   200.72 |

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
  • Raw Worker IPC Round-Trip      : 0.0314 ms/op
  • End-to-End Runtime Task Cost    : 0.0428 ms/op
  • Scheduler + Graph Overhead     : 0.0114 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,945 |       0.36 |       0.39 |       0.39 |       0.39 |
|         100 |     1.1 ms |               89,400 |       0.30 |       0.71 |       0.72 |       0.72 |
|         500 |     2.1 ms |              239,560 |       1.07 |       1.65 |       1.73 |       1.76 |
|        1000 |     3.9 ms |              256,661 |       2.12 |       3.13 |       3.27 |       3.31 |
|        5000 |    26.7 ms |              187,486 |      13.03 |      18.40 |      18.42 |      18.43 |
|       10000 |    53.6 ms |              186,665 |      30.64 |      43.34 |      43.76 |      43.78 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 79.14 MB
  • V8/JSC Heap Used             : 1.23 MB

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
| 1 CPU + 1 IO  |       2 |   44.2 ms |            226,304 |    21.05 |    33.25 |    33.77 |    33.91 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   40.4 ms |            247,367 |    20.97 |    31.41 |    31.62 |    31.64 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   44.0 ms |            227,514 |    21.77 |    35.31 |    35.74 |    35.81 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   39.5 ms |            253,014 |    17.97 |    31.52 |    31.89 |    31.93 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 113.1 ms
  • Peak Throughput Rate       : 221,114 ops/sec
  • Latency Distribution       : p50: 60.63ms | p90: 94.39ms | p99: 94.82ms | p99.9: 94.95ms | Max: 94.98ms
  • Memory (RSS)               : Baseline: 96.9 MB | Peak: 128.5 MB | Cooldown: 101.4 MB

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
|        1000 |    8.6 ms |            115,916 |     4.00 |     5.70 |     6.64 |       6.76 |     6.76 |
|        5000 |   23.2 ms |            215,405 |    10.15 |    14.83 |    16.00 |      16.01 |    16.01 |
|       10000 |   39.9 ms |            250,416 |    20.18 |    31.69 |    32.14 |      32.22 |    32.24 |
|       25000 |   96.7 ms |            258,498 |    49.15 |    72.01 |    74.12 |      74.45 |    74.47 |
|       50000 |  187.2 ms |            267,148 |    91.11 |   143.83 |   153.51 |     154.00 |   154.00 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.5 ms |             79,799 |     5.81 |     9.45 |    11.17 |      11.36 |    11.36 |
|        5000 |   37.1 ms |            134,641 |    18.75 |    28.90 |    29.36 |      29.38 |    29.39 |
|       10000 |   86.9 ms |            115,119 |    40.65 |    71.86 |    76.64 |      76.78 |    76.79 |
|       25000 |  239.4 ms |            104,443 |   122.20 |   207.35 |   217.79 |     218.19 |   218.22 |
|       50000 |  478.2 ms |            104,565 |   239.53 |   406.17 |   442.33 |     443.33 |   443.49 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   25.5 ms |             39,186 |    13.85 |    21.68 |    24.12 |      24.49 |    24.49 |
|        5000 |   99.7 ms |             50,137 |    48.87 |    86.34 |    95.69 |      97.25 |    97.38 |
|       10000 |  206.8 ms |             48,363 |    96.11 |   179.78 |   198.70 |     200.43 |   200.72 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 141.4 MB
  • Settled Cooldown RSS   : 95.8 MB (Clean GC release)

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
| Yatta     |      45,922 |     1.00x |    24% | 1.98ms | 3.56ms | 4.13ms |
| Raw Bun   |      48,782 |     1.06x |     2% | 1.82ms | 3.87ms | 4.80ms |
| Hono      |      50,163 |     1.09x |    13% | 1.90ms | 3.33ms | 3.88ms |
| Elysia    |      50,271 |     1.09x |    27% | 1.79ms | 3.74ms | 4.79ms |
| Express   |      18,200 |     0.40x |     7% | 5.07ms | 9.06ms | 10.01ms |
| Fastify   |      26,576 |     0.58x |    11% | 3.32ms | 6.76ms | 7.60ms |
| Koa       |      18,453 |     0.40x |     8% | 4.74ms | 8.77ms | 9.45ms |

  Yatta vs Raw Bun gap (6%) is inside run-to-run spread (Yatta 24%, Raw 2%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 27%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
