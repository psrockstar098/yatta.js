# Yatta Benchmarks

> Last run: `2026-12-19T10:25:09Z` · commit [`3234b16`](https://github.com/psrockstar098/yatta.js/commit/3234b16720fff7ed16afca378971bb7dce03b704) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 82.5 ms
  • End-to-End Runtime Task Cost    : 0.0250 ms/op
  • Peak RSS Memory        : 196.1 MB
  • RSS Heap Memory             : 95.84 MB
  • Raw Worker IPC Round-Trip      : 0.0198 ms/op
  • Scheduler + Graph Overhead     : 0.0052 ms/op
  • Settled Cooldown RSS   : 83.6 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.49 MB
  • Worker Fleet Event Loop Lag : 10.18 ms (Zero event-loop freezing ⚡)
```

## Framework comparison

Head-to-head HTTP throughput: one `GET /json` route per framework,
20,000 requests at 100 concurrent connections (keep-alive).
Each framework is measured in its own process, three times, and the median is
reported. `Spread` is how far apart a framework's own runs were — if two
frameworks are within each other's spread, the data does not separate them.

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      67,612 |     1.00x |    13% | 1.46ms | 2.80ms | 3.46ms |
| Raw Bun   |      67,021 |     0.99x |    21% | 1.41ms | 2.97ms | 3.32ms |
| Hono      |      70,718 |     1.05x |     9% | 1.45ms | 2.28ms | 3.27ms |
| Elysia    |      65,321 |     0.97x |    33% | 1.40ms | 3.18ms | 3.33ms |
| Express   |      42,283 |     0.63x |    22% | 2.37ms | 3.64ms | 5.20ms |
| Fastify   |      55,092 |     0.81x |    33% | 1.79ms | 2.80ms | 3.38ms |
| Koa       |      45,865 |     0.68x |    31% | 2.15ms | 3.43ms | 4.12ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               13,890 |       0.30 |       0.31 |       0.31 |       0.31 |
|         100 |     0.5 ms |              201,639 |       0.20 |       0.26 |       0.28 |       0.28 |
|         500 |     1.3 ms |              371,686 |       0.62 |       0.97 |       1.03 |       1.05 |
|        1000 |     2.1 ms |              486,014 |       0.99 |       1.53 |       1.58 |       1.62 |
|        5000 |    20.6 ms |              243,300 |      10.88 |      15.27 |      15.33 |      15.34 |
|       10000 |    35.1 ms |              285,284 |      19.45 |      28.19 |      28.51 |      28.54 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.0 ms |            199,039 |     2.19 |     3.07 |     3.80 |       3.86 |     3.86 |
|        5000 |   17.0 ms |            294,936 |     8.85 |    12.33 |    12.53 |      12.56 |    12.56 |
|       10000 |   39.1 ms |            255,930 |    21.60 |    30.52 |    31.16 |      31.28 |    31.29 |
|       25000 |   72.3 ms |            345,546 |    30.51 |    54.55 |    58.45 |      58.48 |    58.48 |
|       50000 |  142.2 ms |            351,568 |    75.92 |   106.89 |   115.04 |     115.24 |   115.24 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.8 ms |            128,060 |     3.77 |     5.76 |     6.72 |       6.83 |     6.83 |
|        5000 |   33.1 ms |            151,169 |    15.70 |    26.25 |    26.98 |      27.04 |    27.04 |
|       10000 |   71.1 ms |            140,567 |    37.01 |    60.06 |    63.57 |      63.62 |    63.63 |
|       25000 |  188.1 ms |            132,879 |    96.44 |   156.58 |   165.34 |     165.90 |   165.92 |
|       50000 |  348.7 ms |            143,390 |   205.57 |   304.92 |   323.56 |     324.24 |   324.29 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   15.1 ms |             66,331 |     8.70 |    13.42 |    14.30 |      14.39 |    14.39 |
|        5000 |   66.9 ms |             74,758 |    30.70 |    57.08 |    62.38 |      63.69 |    63.78 |
|       10000 |  138.7 ms |             72,083 |    61.25 |   119.75 |   132.31 |     134.90 |   135.14 |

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
  • Raw Worker IPC Round-Trip      : 0.0198 ms/op
  • End-to-End Runtime Task Cost    : 0.0250 ms/op
  • Scheduler + Graph Overhead     : 0.0052 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               13,890 |       0.30 |       0.31 |       0.31 |       0.31 |
|         100 |     0.5 ms |              201,639 |       0.20 |       0.26 |       0.28 |       0.28 |
|         500 |     1.3 ms |              371,686 |       0.62 |       0.97 |       1.03 |       1.05 |
|        1000 |     2.1 ms |              486,014 |       0.99 |       1.53 |       1.58 |       1.62 |
|        5000 |    20.6 ms |              243,300 |      10.88 |      15.27 |      15.33 |      15.34 |
|       10000 |    35.1 ms |              285,284 |      19.45 |      28.19 |      28.51 |      28.54 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.18 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 95.84 MB
  • V8/JSC Heap Used             : 13.49 MB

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
| 1 CPU + 1 IO  |       2 |   31.7 ms |            315,505 |    15.71 |    24.03 |    24.46 |    24.55 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   35.1 ms |            285,157 |    19.61 |    25.84 |    25.98 |    26.10 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   26.8 ms |            372,751 |    11.48 |    21.35 |    21.60 |    21.79 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   44.8 ms |            223,370 |    23.25 |    38.85 |    39.22 |    39.24 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 82.5 ms
  • Peak Throughput Rate       : 302,936 ops/sec
  • Latency Distribution       : p50: 44.12ms | p90: 65.68ms | p99: 66.82ms | p99.9: 67.04ms | Max: 67.08ms
  • Memory (RSS)               : Baseline: 99.3 MB | Peak: 133.5 MB | Cooldown: 104.3 MB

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
|        1000 |    5.0 ms |            199,039 |     2.19 |     3.07 |     3.80 |       3.86 |     3.86 |
|        5000 |   17.0 ms |            294,936 |     8.85 |    12.33 |    12.53 |      12.56 |    12.56 |
|       10000 |   39.1 ms |            255,930 |    21.60 |    30.52 |    31.16 |      31.28 |    31.29 |
|       25000 |   72.3 ms |            345,546 |    30.51 |    54.55 |    58.45 |      58.48 |    58.48 |
|       50000 |  142.2 ms |            351,568 |    75.92 |   106.89 |   115.04 |     115.24 |   115.24 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.8 ms |            128,060 |     3.77 |     5.76 |     6.72 |       6.83 |     6.83 |
|        5000 |   33.1 ms |            151,169 |    15.70 |    26.25 |    26.98 |      27.04 |    27.04 |
|       10000 |   71.1 ms |            140,567 |    37.01 |    60.06 |    63.57 |      63.62 |    63.63 |
|       25000 |  188.1 ms |            132,879 |    96.44 |   156.58 |   165.34 |     165.90 |   165.92 |
|       50000 |  348.7 ms |            143,390 |   205.57 |   304.92 |   323.56 |     324.24 |   324.29 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   15.1 ms |             66,331 |     8.70 |    13.42 |    14.30 |      14.39 |    14.39 |
|        5000 |   66.9 ms |             74,758 |    30.70 |    57.08 |    62.38 |      63.69 |    63.78 |
|       10000 |  138.7 ms |             72,083 |    61.25 |   119.75 |   132.31 |     134.90 |   135.14 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 196.1 MB
  • Settled Cooldown RSS   : 83.6 MB (Clean GC release)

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
| Yatta     |      67,612 |     1.00x |    13% | 1.46ms | 2.80ms | 3.46ms |
| Raw Bun   |      67,021 |     0.99x |    21% | 1.41ms | 2.97ms | 3.32ms |
| Hono      |      70,718 |     1.05x |     9% | 1.45ms | 2.28ms | 3.27ms |
| Elysia    |      65,321 |     0.97x |    33% | 1.40ms | 3.18ms | 3.33ms |
| Express   |      42,283 |     0.63x |    22% | 2.37ms | 3.64ms | 5.20ms |
| Fastify   |      55,092 |     0.81x |    33% | 1.79ms | 2.80ms | 3.38ms |
| Koa       |      45,865 |     0.68x |    31% | 2.15ms | 3.43ms | 4.12ms |

  Yatta vs Raw Bun gap (1%) is inside run-to-run spread (Yatta 13%, Raw 21%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 33%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
