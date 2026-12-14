# Yatta Benchmarks

> Last run: `2026-12-14T13:55:28Z` · commit [`fc75273`](https://github.com/psrockstar098/yatta.js/commit/fc75273634fb67277526ade5525c7cf6dc98d80b) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 118.5 ms
  • End-to-End Runtime Task Cost    : 0.0273 ms/op
  • Peak RSS Memory        : 230.0 MB
  • RSS Heap Memory             : 98.27 MB
  • Raw Worker IPC Round-Trip      : 0.0205 ms/op
  • Scheduler + Graph Overhead     : 0.0068 ms/op
  • Settled Cooldown RSS   : 187.2 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.46 MB
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)
```

## Framework comparison

Head-to-head HTTP throughput: one `GET /json` route per framework,
20,000 requests at 100 concurrent connections (keep-alive).
Each framework is measured in its own process, three times, and the median is
reported. `Spread` is how far apart a framework's own runs were — if two
frameworks are within each other's spread, the data does not separate them.

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      62,324 |     1.00x |     5% | 1.68ms | 2.33ms | 3.02ms |
| Raw Bun   |      45,910 |     0.74x |     2% | 1.87ms | 3.97ms | 4.55ms |
| Hono      |      61,716 |     0.99x |    11% | 1.62ms | 2.98ms | 3.72ms |
| Elysia    |      50,287 |     0.81x |    35% | 1.72ms | 3.82ms | 3.96ms |
| Express   |      24,639 |     0.40x |     5% | 3.88ms | 6.90ms | 8.52ms |
| Fastify   |      34,499 |     0.55x |    13% | 2.81ms | 4.92ms | 5.40ms |
| Koa       |      27,726 |     0.44x |    13% | 3.44ms | 6.44ms | 7.88ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               13,710 |       0.40 |       0.41 |       0.41 |       0.41 |
|         100 |     0.9 ms |              106,206 |       0.32 |       0.49 |       0.53 |       0.53 |
|         500 |     1.8 ms |              276,476 |       0.92 |       1.15 |       1.20 |       1.22 |
|        1000 |     3.4 ms |              290,964 |       1.73 |       2.60 |       2.79 |       2.84 |
|        5000 |    22.6 ms |              220,926 |      12.71 |      15.57 |      15.57 |      15.58 |
|       10000 |    45.8 ms |              218,471 |      23.49 |      36.11 |      36.42 |      36.49 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.7 ms |            130,157 |     3.09 |     5.02 |     6.38 |       6.47 |     6.47 |
|        5000 |   21.2 ms |            236,004 |     8.12 |    14.87 |    15.35 |      15.37 |    15.37 |
|       10000 |   46.2 ms |            216,322 |    24.13 |    38.19 |    38.73 |      38.78 |    38.79 |
|       25000 |   96.5 ms |            259,188 |    49.57 |    73.97 |    76.81 |      77.02 |    77.02 |
|       50000 |  181.5 ms |            275,473 |    96.30 |   145.90 |   154.26 |     154.37 |   154.41 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.8 ms |            102,068 |     4.89 |     7.42 |     8.56 |       8.68 |     8.68 |
|        5000 |   39.8 ms |            125,618 |    20.52 |    31.11 |    31.91 |      31.96 |    31.97 |
|       10000 |   71.0 ms |            140,894 |    35.21 |    58.21 |    61.14 |      61.29 |    61.32 |
|       25000 |  194.0 ms |            128,838 |   105.99 |   172.05 |   180.49 |     180.87 |   180.89 |
|       50000 |  405.0 ms |            123,461 |   204.39 |   343.24 |   367.40 |     371.86 |   372.11 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   28.7 ms |             34,859 |    10.36 |    26.19 |    27.74 |      27.97 |    27.97 |
|        5000 |   71.4 ms |             70,018 |    37.03 |    61.17 |    68.10 |      69.33 |    69.43 |
|       10000 |  140.7 ms |             71,073 |    69.17 |   121.18 |   135.01 |     137.64 |   137.87 |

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
  • Raw Worker IPC Round-Trip      : 0.0205 ms/op
  • End-to-End Runtime Task Cost    : 0.0273 ms/op
  • Scheduler + Graph Overhead     : 0.0068 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               13,710 |       0.40 |       0.41 |       0.41 |       0.41 |
|         100 |     0.9 ms |              106,206 |       0.32 |       0.49 |       0.53 |       0.53 |
|         500 |     1.8 ms |              276,476 |       0.92 |       1.15 |       1.20 |       1.22 |
|        1000 |     3.4 ms |              290,964 |       1.73 |       2.60 |       2.79 |       2.84 |
|        5000 |    22.6 ms |              220,926 |      12.71 |      15.57 |      15.57 |      15.58 |
|       10000 |    45.8 ms |              218,471 |      23.49 |      36.11 |      36.42 |      36.49 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 98.27 MB
  • V8/JSC Heap Used             : 13.46 MB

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
| 1 CPU + 1 IO  |       2 |   50.6 ms |            197,464 |    23.83 |    35.45 |    35.88 |    36.00 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   46.5 ms |            215,103 |    22.20 |    35.20 |    35.25 |    35.27 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   37.4 ms |            267,334 |    17.70 |    30.01 |    30.57 |    30.96 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   41.9 ms |            238,906 |    22.23 |    31.07 |    31.41 |    31.46 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 118.5 ms
  • Peak Throughput Rate       : 210,971 ops/sec
  • Latency Distribution       : p50: 62.58ms | p90: 92.56ms | p99: 94.85ms | p99.9: 95.02ms | Max: 95.03ms
  • Memory (RSS)               : Baseline: 109.8 MB | Peak: 131.2 MB | Cooldown: 87.8 MB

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
|        1000 |    7.7 ms |            130,157 |     3.09 |     5.02 |     6.38 |       6.47 |     6.47 |
|        5000 |   21.2 ms |            236,004 |     8.12 |    14.87 |    15.35 |      15.37 |    15.37 |
|       10000 |   46.2 ms |            216,322 |    24.13 |    38.19 |    38.73 |      38.78 |    38.79 |
|       25000 |   96.5 ms |            259,188 |    49.57 |    73.97 |    76.81 |      77.02 |    77.02 |
|       50000 |  181.5 ms |            275,473 |    96.30 |   145.90 |   154.26 |     154.37 |   154.41 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.8 ms |            102,068 |     4.89 |     7.42 |     8.56 |       8.68 |     8.68 |
|        5000 |   39.8 ms |            125,618 |    20.52 |    31.11 |    31.91 |      31.96 |    31.97 |
|       10000 |   71.0 ms |            140,894 |    35.21 |    58.21 |    61.14 |      61.29 |    61.32 |
|       25000 |  194.0 ms |            128,838 |   105.99 |   172.05 |   180.49 |     180.87 |   180.89 |
|       50000 |  405.0 ms |            123,461 |   204.39 |   343.24 |   367.40 |     371.86 |   372.11 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   28.7 ms |             34,859 |    10.36 |    26.19 |    27.74 |      27.97 |    27.97 |
|        5000 |   71.4 ms |             70,018 |    37.03 |    61.17 |    68.10 |      69.33 |    69.43 |
|       10000 |  140.7 ms |             71,073 |    69.17 |   121.18 |   135.01 |     137.64 |   137.87 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 230.0 MB
  • Settled Cooldown RSS   : 187.2 MB (Clean GC release)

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
| Yatta     |      62,324 |     1.00x |     5% | 1.68ms | 2.33ms | 3.02ms |
| Raw Bun   |      45,910 |     0.74x |     2% | 1.87ms | 3.97ms | 4.55ms |
| Hono      |      61,716 |     0.99x |    11% | 1.62ms | 2.98ms | 3.72ms |
| Elysia    |      50,287 |     0.81x |    35% | 1.72ms | 3.82ms | 3.96ms |
| Express   |      24,639 |     0.40x |     5% | 3.88ms | 6.90ms | 8.52ms |
| Fastify   |      34,499 |     0.55x |    13% | 2.81ms | 4.92ms | 5.40ms |
| Koa       |      27,726 |     0.44x |    13% | 3.44ms | 6.44ms | 7.88ms |

  Yatta dispatch adds about -5.7µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
