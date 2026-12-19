# Yatta Benchmarks

> Last run: `2026-12-19T10:48:40Z` · commit [`b2fb521`](https://github.com/psrockstar098/yatta.js/commit/b2fb52131e50273801178de7c4b53ec18ae0246f) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 85.4 ms
  • End-to-End Runtime Task Cost    : 0.0282 ms/op
  • Peak RSS Memory        : 215.3 MB
  • RSS Heap Memory             : 94.96 MB
  • Raw Worker IPC Round-Trip      : 0.0216 ms/op
  • Scheduler + Graph Overhead     : 0.0066 ms/op
  • Settled Cooldown RSS   : 72.3 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.42 MB
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      62,015 |     1.00x |    33% | 1.66ms | 2.45ms | 3.12ms |
| Raw Bun   |      52,676 |     0.85x |     8% | 1.69ms | 3.74ms | 3.92ms |
| Hono      |      64,044 |     1.03x |    10% | 1.62ms | 2.32ms | 3.00ms |
| Elysia    |      58,585 |     0.94x |     9% | 1.59ms | 3.31ms | 3.89ms |
| Express   |      29,581 |     0.48x |     8% | 3.17ms | 5.59ms | 6.86ms |
| Fastify   |      44,170 |     0.71x |     7% | 2.17ms | 4.01ms | 4.43ms |
| Koa       |      33,450 |     0.54x |    12% | 2.68ms | 5.14ms | 5.81ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               15,186 |       0.26 |       0.29 |       0.29 |       0.29 |
|         100 |     0.7 ms |              144,743 |       0.28 |       0.55 |       0.58 |       0.58 |
|         500 |     1.4 ms |              347,369 |       0.72 |       1.11 |       1.17 |       1.19 |
|        1000 |     2.7 ms |              370,306 |       1.38 |       1.95 |       1.97 |       1.98 |
|        5000 |    19.4 ms |              258,198 |       9.72 |      14.34 |      14.36 |      14.36 |
|       10000 |    38.3 ms |              261,005 |      20.47 |      30.81 |      31.48 |      31.52 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.8 ms |            173,572 |     2.56 |     3.69 |     4.41 |       4.51 |     4.51 |
|        5000 |   23.6 ms |            212,087 |     9.66 |    14.61 |    15.01 |      15.01 |    15.01 |
|       10000 |   35.9 ms |            278,551 |    18.64 |    27.91 |    29.17 |      29.22 |    29.22 |
|       25000 |   87.4 ms |            286,070 |    41.99 |    63.33 |    67.08 |      67.29 |    67.29 |
|       50000 |  160.7 ms |            311,140 |    79.23 |   126.87 |   136.43 |     136.81 |   136.88 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.4 ms |            106,227 |     4.56 |     6.95 |     7.92 |       8.03 |     8.03 |
|        5000 |   38.6 ms |            129,547 |    18.47 |    30.01 |    30.90 |      30.94 |    30.95 |
|       10000 |   76.5 ms |            130,665 |    37.47 |    62.61 |    65.06 |      65.13 |    65.14 |
|       25000 |  197.9 ms |            126,343 |    99.51 |   171.97 |   180.98 |     181.38 |   181.40 |
|       50000 |  389.3 ms |            128,423 |   203.83 |   322.18 |   352.60 |     353.64 |   353.69 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.4 ms |             61,023 |     8.89 |    13.94 |    15.49 |      15.70 |    15.70 |
|        5000 |   71.6 ms |             69,793 |    35.22 |    60.29 |    66.83 |      68.05 |    68.14 |
|       10000 |  142.7 ms |             70,100 |    66.79 |   118.51 |   132.81 |     134.91 |   135.11 |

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
  • Raw Worker IPC Round-Trip      : 0.0216 ms/op
  • End-to-End Runtime Task Cost    : 0.0282 ms/op
  • Scheduler + Graph Overhead     : 0.0066 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               15,186 |       0.26 |       0.29 |       0.29 |       0.29 |
|         100 |     0.7 ms |              144,743 |       0.28 |       0.55 |       0.58 |       0.58 |
|         500 |     1.4 ms |              347,369 |       0.72 |       1.11 |       1.17 |       1.19 |
|        1000 |     2.7 ms |              370,306 |       1.38 |       1.95 |       1.97 |       1.98 |
|        5000 |    19.4 ms |              258,198 |       9.72 |      14.34 |      14.36 |      14.36 |
|       10000 |    38.3 ms |              261,005 |      20.47 |      30.81 |      31.48 |      31.52 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 94.96 MB
  • V8/JSC Heap Used             : 13.42 MB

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
| 1 CPU + 1 IO  |       2 |   43.8 ms |            228,221 |    21.40 |    33.03 |    33.45 |    33.67 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   36.2 ms |            275,911 |    17.33 |    28.92 |    29.11 |    29.13 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   33.2 ms |            301,003 |    15.87 |    27.00 |    27.41 |    27.70 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   34.5 ms |            289,978 |    15.71 |    27.18 |    27.45 |    27.47 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 85.4 ms
  • Peak Throughput Rate       : 292,889 ops/sec
  • Latency Distribution       : p50: 44.85ms | p90: 71.14ms | p99: 71.42ms | p99.9: 71.55ms | Max: 71.55ms
  • Memory (RSS)               : Baseline: 97.3 MB | Peak: 130.8 MB | Cooldown: 73.3 MB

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
|        1000 |    5.8 ms |            173,572 |     2.56 |     3.69 |     4.41 |       4.51 |     4.51 |
|        5000 |   23.6 ms |            212,087 |     9.66 |    14.61 |    15.01 |      15.01 |    15.01 |
|       10000 |   35.9 ms |            278,551 |    18.64 |    27.91 |    29.17 |      29.22 |    29.22 |
|       25000 |   87.4 ms |            286,070 |    41.99 |    63.33 |    67.08 |      67.29 |    67.29 |
|       50000 |  160.7 ms |            311,140 |    79.23 |   126.87 |   136.43 |     136.81 |   136.88 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.4 ms |            106,227 |     4.56 |     6.95 |     7.92 |       8.03 |     8.03 |
|        5000 |   38.6 ms |            129,547 |    18.47 |    30.01 |    30.90 |      30.94 |    30.95 |
|       10000 |   76.5 ms |            130,665 |    37.47 |    62.61 |    65.06 |      65.13 |    65.14 |
|       25000 |  197.9 ms |            126,343 |    99.51 |   171.97 |   180.98 |     181.38 |   181.40 |
|       50000 |  389.3 ms |            128,423 |   203.83 |   322.18 |   352.60 |     353.64 |   353.69 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.4 ms |             61,023 |     8.89 |    13.94 |    15.49 |      15.70 |    15.70 |
|        5000 |   71.6 ms |             69,793 |    35.22 |    60.29 |    66.83 |      68.05 |    68.14 |
|       10000 |  142.7 ms |             70,100 |    66.79 |   118.51 |   132.81 |     134.91 |   135.11 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 215.3 MB
  • Settled Cooldown RSS   : 72.3 MB (Clean GC release)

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
| Yatta     |      62,015 |     1.00x |    33% | 1.66ms | 2.45ms | 3.12ms |
| Raw Bun   |      52,676 |     0.85x |     8% | 1.69ms | 3.74ms | 3.92ms |
| Hono      |      64,044 |     1.03x |    10% | 1.62ms | 2.32ms | 3.00ms |
| Elysia    |      58,585 |     0.94x |     9% | 1.59ms | 3.31ms | 3.89ms |
| Express   |      29,581 |     0.48x |     8% | 3.17ms | 5.59ms | 6.86ms |
| Fastify   |      44,170 |     0.71x |     7% | 2.17ms | 4.01ms | 4.43ms |
| Koa       |      33,450 |     0.54x |    12% | 2.68ms | 5.14ms | 5.81ms |

  Yatta vs Raw Bun gap (15%) is inside run-to-run spread (Yatta 33%, Raw 8%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 33%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
