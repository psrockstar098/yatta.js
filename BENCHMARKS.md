# Yatta Benchmarks

> Last run: `2026-12-19T11:24:05Z` · commit [`2eb4c53`](https://github.com/psrockstar098/yatta.js/commit/2eb4c53f9df3fa74e669954bf97815097c3dbd10) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 109.1 ms
  • End-to-End Runtime Task Cost    : 0.0408 ms/op
  • Peak RSS Memory        : 213.5 MB
  • RSS Heap Memory             : 84.86 MB
  • Raw Worker IPC Round-Trip      : 0.0308 ms/op
  • Scheduler + Graph Overhead     : 0.0100 ms/op
  • Settled Cooldown RSS   : 173.1 MB (Clean GC release)
  • V8/JSC Heap Used             : 1.24 MB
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
| Yatta     |      43,694 |     1.00x |    37% | 2.01ms | 3.77ms | 4.25ms |
| Raw Bun   |      48,915 |     1.12x |     6% | 2.08ms | 3.80ms | 4.79ms |
| Hono      |      47,712 |     1.09x |    15% | 1.91ms | 3.33ms | 3.86ms |
| Elysia    |      47,532 |     1.09x |    32% | 1.90ms | 4.47ms | 4.82ms |
| Express   |      17,481 |     0.40x |     8% | 4.97ms | 9.16ms | 9.86ms |
| Fastify   |      26,491 |     0.61x |    14% | 3.43ms | 6.69ms | 7.65ms |
| Koa       |      19,576 |     0.45x |    16% | 4.47ms | 8.47ms | 9.35ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               13,306 |       0.39 |       0.44 |       0.44 |       0.44 |
|         100 |     1.4 ms |               72,311 |       0.32 |       0.95 |       0.98 |       0.98 |
|         500 |     2.0 ms |              245,520 |       0.98 |       1.64 |       1.72 |       1.75 |
|        1000 |     3.9 ms |              253,825 |       1.85 |       2.97 |       3.11 |       3.15 |
|        5000 |    22.5 ms |              222,340 |      11.34 |      15.62 |      15.64 |      15.64 |
|       10000 |    40.9 ms |              244,217 |      21.25 |      31.32 |      31.74 |      31.77 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.1 ms |            122,984 |     3.89 |     5.54 |     6.76 |       7.04 |     7.04 |
|        5000 |   23.4 ms |            213,379 |    11.36 |    15.32 |    15.85 |      15.88 |    15.88 |
|       10000 |   44.2 ms |            226,382 |    22.49 |    35.03 |    35.48 |      35.56 |    35.57 |
|       25000 |   99.1 ms |            252,241 |    50.49 |    72.68 |    75.94 |      76.25 |    76.25 |
|       50000 |  210.1 ms |            237,990 |    99.63 |   164.91 |   176.59 |     177.10 |   177.11 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.8 ms |             78,400 |     6.29 |     8.62 |     9.84 |      10.07 |    10.07 |
|        5000 |   39.9 ms |            125,445 |    19.45 |    29.41 |    30.39 |      30.44 |    30.44 |
|       10000 |   79.2 ms |            126,324 |    42.16 |    66.19 |    69.11 |      69.20 |    69.20 |
|       25000 |  257.0 ms |             97,286 |   135.05 |   224.69 |   239.21 |     239.44 |   239.47 |
|       50000 |  513.4 ms |             97,384 |   264.37 |   438.73 |   474.71 |     475.79 |   475.86 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   26.7 ms |             37,440 |    13.86 |    23.02 |    25.26 |      25.65 |    25.65 |
|        5000 |   98.6 ms |             50,687 |    50.98 |    83.95 |    94.67 |      96.14 |    96.26 |
|       10000 |  209.3 ms |             47,782 |    99.21 |   183.08 |   199.80 |     202.76 |   203.09 |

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
  • Raw Worker IPC Round-Trip      : 0.0308 ms/op
  • End-to-End Runtime Task Cost    : 0.0408 ms/op
  • Scheduler + Graph Overhead     : 0.0100 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               13,306 |       0.39 |       0.44 |       0.44 |       0.44 |
|         100 |     1.4 ms |               72,311 |       0.32 |       0.95 |       0.98 |       0.98 |
|         500 |     2.0 ms |              245,520 |       0.98 |       1.64 |       1.72 |       1.75 |
|        1000 |     3.9 ms |              253,825 |       1.85 |       2.97 |       3.11 |       3.15 |
|        5000 |    22.5 ms |              222,340 |      11.34 |      15.62 |      15.64 |      15.64 |
|       10000 |    40.9 ms |              244,217 |      21.25 |      31.32 |      31.74 |      31.77 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 84.86 MB
  • V8/JSC Heap Used             : 1.24 MB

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
| 1 CPU + 1 IO  |       2 |   47.0 ms |            212,981 |    21.11 |    34.64 |    35.07 |    35.21 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   43.2 ms |            231,671 |    19.79 |    33.15 |    33.37 |    33.39 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   44.4 ms |            225,065 |    21.07 |    35.25 |    35.90 |    36.40 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   45.0 ms |            222,394 |    20.49 |    35.48 |    35.84 |    35.88 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 109.1 ms
  • Peak Throughput Rate       : 229,241 ops/sec
  • Latency Distribution       : p50: 54.43ms | p90: 87.21ms | p99: 88.83ms | p99.9: 89.14ms | Max: 89.15ms
  • Memory (RSS)               : Baseline: 98.7 MB | Peak: 131.4 MB | Cooldown: 104.5 MB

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
|        1000 |    8.1 ms |            122,984 |     3.89 |     5.54 |     6.76 |       7.04 |     7.04 |
|        5000 |   23.4 ms |            213,379 |    11.36 |    15.32 |    15.85 |      15.88 |    15.88 |
|       10000 |   44.2 ms |            226,382 |    22.49 |    35.03 |    35.48 |      35.56 |    35.57 |
|       25000 |   99.1 ms |            252,241 |    50.49 |    72.68 |    75.94 |      76.25 |    76.25 |
|       50000 |  210.1 ms |            237,990 |    99.63 |   164.91 |   176.59 |     177.10 |   177.11 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.8 ms |             78,400 |     6.29 |     8.62 |     9.84 |      10.07 |    10.07 |
|        5000 |   39.9 ms |            125,445 |    19.45 |    29.41 |    30.39 |      30.44 |    30.44 |
|       10000 |   79.2 ms |            126,324 |    42.16 |    66.19 |    69.11 |      69.20 |    69.20 |
|       25000 |  257.0 ms |             97,286 |   135.05 |   224.69 |   239.21 |     239.44 |   239.47 |
|       50000 |  513.4 ms |             97,384 |   264.37 |   438.73 |   474.71 |     475.79 |   475.86 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   26.7 ms |             37,440 |    13.86 |    23.02 |    25.26 |      25.65 |    25.65 |
|        5000 |   98.6 ms |             50,687 |    50.98 |    83.95 |    94.67 |      96.14 |    96.26 |
|       10000 |  209.3 ms |             47,782 |    99.21 |   183.08 |   199.80 |     202.76 |   203.09 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 213.5 MB
  • Settled Cooldown RSS   : 173.1 MB (Clean GC release)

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
| Yatta     |      43,694 |     1.00x |    37% | 2.01ms | 3.77ms | 4.25ms |
| Raw Bun   |      48,915 |     1.12x |     6% | 2.08ms | 3.80ms | 4.79ms |
| Hono      |      47,712 |     1.09x |    15% | 1.91ms | 3.33ms | 3.86ms |
| Elysia    |      47,532 |     1.09x |    32% | 1.90ms | 4.47ms | 4.82ms |
| Express   |      17,481 |     0.40x |     8% | 4.97ms | 9.16ms | 9.86ms |
| Fastify   |      26,491 |     0.61x |    14% | 3.43ms | 6.69ms | 7.65ms |
| Koa       |      19,576 |     0.45x |    16% | 4.47ms | 8.47ms | 9.35ms |

  Yatta vs Raw Bun gap (12%) is inside run-to-run spread (Yatta 37%, Raw 6%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 37%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
