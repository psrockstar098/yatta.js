# Yatta Benchmarks

> Last run: `2026-12-19T11:19:58Z` · commit [`555a43d`](https://github.com/psrockstar098/yatta.js/commit/555a43df521fa02a820b13aad427c513ea4cce89) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 106.4 ms
  • End-to-End Runtime Task Cost    : 0.0418 ms/op
  • Peak RSS Memory        : 213.0 MB
  • RSS Heap Memory             : 81.95 MB
  • Raw Worker IPC Round-Trip      : 0.0346 ms/op
  • Scheduler + Graph Overhead     : 0.0072 ms/op
  • Settled Cooldown RSS   : 165.0 MB (Clean GC release)
  • V8/JSC Heap Used             : 1.23 MB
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
| Yatta     |      43,154 |     1.00x |    11% | 2.16ms | 3.81ms | 4.53ms |
| Raw Bun   |      47,930 |     1.11x |    22% | 2.14ms | 3.11ms | 4.57ms |
| Hono      |      45,204 |     1.05x |    16% | 2.06ms | 3.77ms | 4.40ms |
| Elysia    |      48,200 |     1.12x |     8% | 1.92ms | 3.20ms | 4.63ms |
| Express   |      16,140 |     0.37x |    13% | 5.57ms | 9.81ms | 10.92ms |
| Fastify   |      24,971 |     0.58x |    11% | 3.47ms | 7.11ms | 7.96ms |
| Koa       |      17,489 |     0.41x |     6% | 5.19ms | 9.14ms | 9.88ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               11,910 |       0.39 |       0.42 |       0.42 |       0.42 |
|         100 |     0.8 ms |              125,928 |       0.36 |       0.53 |       0.57 |       0.57 |
|         500 |     2.5 ms |              197,401 |       1.18 |       1.79 |       1.89 |       1.93 |
|        1000 |     4.1 ms |              246,508 |       2.09 |       3.27 |       3.41 |       3.45 |
|        5000 |    30.4 ms |              164,214 |      15.72 |      21.46 |      21.52 |      21.53 |
|       10000 |    56.9 ms |              175,711 |      31.05 |      44.32 |      45.08 |      45.14 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   10.0 ms |             99,556 |     4.45 |     7.45 |     8.36 |       8.76 |     8.76 |
|        5000 |   29.5 ms |            169,768 |    14.32 |    21.61 |    22.03 |      22.05 |    22.05 |
|       10000 |   50.7 ms |            197,202 |    27.08 |    39.87 |    40.78 |      40.99 |    41.01 |
|       25000 |  126.0 ms |            198,388 |    67.13 |    95.58 |   100.47 |     100.57 |   100.58 |
|       50000 |  252.4 ms |            198,101 |   130.28 |   209.58 |   220.44 |     220.57 |   220.57 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   14.2 ms |             70,371 |     7.04 |    10.64 |    12.45 |      12.64 |    12.64 |
|        5000 |   51.9 ms |             96,265 |    24.71 |    40.28 |    41.36 |      41.44 |    41.44 |
|       10000 |  109.0 ms |             91,739 |    56.45 |    92.10 |    94.91 |      95.03 |    95.04 |
|       25000 |  275.1 ms |             90,860 |   149.11 |   242.25 |   254.43 |     254.95 |   254.98 |
|       50000 |  486.3 ms |            102,819 |   262.77 |   403.07 |   437.62 |     438.64 |   438.65 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   26.8 ms |             37,284 |    14.33 |    23.30 |    25.57 |      25.90 |    25.90 |
|        5000 |  129.8 ms |             38,512 |    63.80 |   105.42 |   123.96 |     125.38 |   125.51 |
|       10000 |  215.5 ms |             46,400 |   104.10 |   186.39 |   207.75 |     211.29 |   211.65 |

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
  • Raw Worker IPC Round-Trip      : 0.0346 ms/op
  • End-to-End Runtime Task Cost    : 0.0418 ms/op
  • Scheduler + Graph Overhead     : 0.0072 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               11,910 |       0.39 |       0.42 |       0.42 |       0.42 |
|         100 |     0.8 ms |              125,928 |       0.36 |       0.53 |       0.57 |       0.57 |
|         500 |     2.5 ms |              197,401 |       1.18 |       1.79 |       1.89 |       1.93 |
|        1000 |     4.1 ms |              246,508 |       2.09 |       3.27 |       3.41 |       3.45 |
|        5000 |    30.4 ms |              164,214 |      15.72 |      21.46 |      21.52 |      21.53 |
|       10000 |    56.9 ms |              175,711 |      31.05 |      44.32 |      45.08 |      45.14 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.14 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 81.95 MB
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
| 1 CPU + 1 IO  |       2 |   73.0 ms |            136,998 |    33.67 |    58.42 |    59.63 |    59.83 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   48.8 ms |            204,913 |    25.65 |    37.92 |    38.15 |    38.19 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   36.3 ms |            275,747 |    17.15 |    27.71 |    29.11 |    29.50 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   44.4 ms |            225,301 |    22.87 |    34.86 |    35.05 |    35.14 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 106.4 ms
  • Peak Throughput Rate       : 235,045 ops/sec
  • Latency Distribution       : p50: 51.97ms | p90: 86.22ms | p99: 88.52ms | p99.9: 88.57ms | Max: 88.57ms
  • Memory (RSS)               : Baseline: 107.2 MB | Peak: 131.2 MB | Cooldown: 68.6 MB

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
|        1000 |   10.0 ms |             99,556 |     4.45 |     7.45 |     8.36 |       8.76 |     8.76 |
|        5000 |   29.5 ms |            169,768 |    14.32 |    21.61 |    22.03 |      22.05 |    22.05 |
|       10000 |   50.7 ms |            197,202 |    27.08 |    39.87 |    40.78 |      40.99 |    41.01 |
|       25000 |  126.0 ms |            198,388 |    67.13 |    95.58 |   100.47 |     100.57 |   100.58 |
|       50000 |  252.4 ms |            198,101 |   130.28 |   209.58 |   220.44 |     220.57 |   220.57 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   14.2 ms |             70,371 |     7.04 |    10.64 |    12.45 |      12.64 |    12.64 |
|        5000 |   51.9 ms |             96,265 |    24.71 |    40.28 |    41.36 |      41.44 |    41.44 |
|       10000 |  109.0 ms |             91,739 |    56.45 |    92.10 |    94.91 |      95.03 |    95.04 |
|       25000 |  275.1 ms |             90,860 |   149.11 |   242.25 |   254.43 |     254.95 |   254.98 |
|       50000 |  486.3 ms |            102,819 |   262.77 |   403.07 |   437.62 |     438.64 |   438.65 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   26.8 ms |             37,284 |    14.33 |    23.30 |    25.57 |      25.90 |    25.90 |
|        5000 |  129.8 ms |             38,512 |    63.80 |   105.42 |   123.96 |     125.38 |   125.51 |
|       10000 |  215.5 ms |             46,400 |   104.10 |   186.39 |   207.75 |     211.29 |   211.65 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 213.0 MB
  • Settled Cooldown RSS   : 165.0 MB (Clean GC release)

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
| Yatta     |      43,154 |     1.00x |    11% | 2.16ms | 3.81ms | 4.53ms |
| Raw Bun   |      47,930 |     1.11x |    22% | 2.14ms | 3.11ms | 4.57ms |
| Hono      |      45,204 |     1.05x |    16% | 2.06ms | 3.77ms | 4.40ms |
| Elysia    |      48,200 |     1.12x |     8% | 1.92ms | 3.20ms | 4.63ms |
| Express   |      16,140 |     0.37x |    13% | 5.57ms | 9.81ms | 10.92ms |
| Fastify   |      24,971 |     0.58x |    11% | 3.47ms | 7.11ms | 7.96ms |
| Koa       |      17,489 |     0.41x |     6% | 5.19ms | 9.14ms | 9.88ms |

  Yatta vs Raw Bun gap (11%) is inside run-to-run spread (Yatta 11%, Raw 22%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 22%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
