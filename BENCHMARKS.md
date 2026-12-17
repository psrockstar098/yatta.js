# Yatta Benchmarks

> Last run: `2026-12-17T12:38:38Z` · commit [`388b68d`](https://github.com/psrockstar098/yatta.js/commit/388b68d06157e5430827e58bb2c5cfb13e477d50) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 102.0 ms
  • End-to-End Runtime Task Cost    : 0.0335 ms/op
  • Peak RSS Memory        : 207.3 MB
  • RSS Heap Memory             : 81.30 MB
  • Raw Worker IPC Round-Trip      : 0.0379 ms/op
  • Scheduler + Graph Overhead     : -0.0044 ms/op
  • Settled Cooldown RSS   : 172.0 MB (Clean GC release)
  • V8/JSC Heap Used             : 1.24 MB
  • Worker Fleet Event Loop Lag : 10.13 ms (Zero event-loop freezing ⚡)
```

## Framework comparison

Head-to-head HTTP throughput: one `GET /json` route per framework,
20,000 requests at 100 concurrent connections (keep-alive).
Each framework is measured in its own process, three times, and the median is
reported. `Spread` is how far apart a framework's own runs were — if two
frameworks are within each other's spread, the data does not separate them.

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      46,694 |     1.00x |     8% | 2.03ms | 3.69ms | 4.91ms |
| Raw Bun   |      35,140 |     0.75x |     8% | 2.42ms | 4.99ms | 5.13ms |
| Hono      |      43,197 |     0.93x |     9% | 2.14ms | 4.29ms | 4.96ms |
| Elysia    |      37,409 |     0.80x |     5% | 2.32ms | 4.49ms | 5.23ms |
| Express   |      20,635 |     0.44x |     2% | 4.40ms | 8.42ms | 9.73ms |
| Fastify   |      28,582 |     0.61x |     5% | 3.14ms | 6.08ms | 7.49ms |
| Koa       |      22,549 |     0.48x |     4% | 4.05ms | 7.89ms | 9.23ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,337 |       0.39 |       0.41 |       0.41 |       0.41 |
|         100 |     1.0 ms |               99,859 |       0.30 |       0.66 |       0.67 |       0.67 |
|         500 |     2.2 ms |              231,740 |       1.16 |       1.75 |       1.83 |       1.85 |
|        1000 |     4.2 ms |              236,997 |       2.16 |       3.42 |       3.62 |       3.67 |
|        5000 |    21.8 ms |              228,920 |      11.69 |      14.49 |      14.50 |      14.52 |
|       10000 |    39.2 ms |              255,385 |      20.85 |      30.52 |      30.63 |      30.72 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.3 ms |            107,638 |     4.27 |     6.25 |     7.39 |       7.48 |     7.48 |
|        5000 |   28.6 ms |            174,576 |    12.94 |    17.69 |    18.82 |      18.88 |    18.88 |
|       10000 |   57.9 ms |            172,800 |    28.43 |    44.15 |    47.87 |      47.89 |    47.89 |
|       25000 |  105.9 ms |            236,088 |    53.38 |    73.05 |    76.76 |      76.86 |    76.87 |
|       50000 |  201.2 ms |            248,551 |   102.91 |   148.25 |   161.09 |     161.15 |   161.20 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   15.6 ms |             64,278 |     9.08 |    11.85 |    13.70 |      13.83 |    13.83 |
|        5000 |   51.1 ms |             97,865 |    25.16 |    38.44 |    39.82 |      39.87 |    39.87 |
|       10000 |  110.0 ms |             90,916 |    60.72 |    94.06 |    98.05 |      98.24 |    98.25 |
|       25000 |  290.1 ms |             86,168 |   150.11 |   251.62 |   269.38 |     269.56 |   269.57 |
|       50000 |  502.3 ms |             99,537 |   259.26 |   420.48 |   451.31 |     452.14 |   452.43 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   21.9 ms |             45,693 |    11.34 |    17.95 |    20.37 |      20.63 |    20.63 |
|        5000 |  108.3 ms |             46,179 |    48.12 |    89.20 |   103.24 |     104.70 |   104.83 |
|       10000 |  211.5 ms |             47,279 |   100.60 |   178.16 |   204.02 |     206.45 |   206.70 |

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
  • Raw Worker IPC Round-Trip      : 0.0379 ms/op
  • End-to-End Runtime Task Cost    : 0.0335 ms/op
  • Scheduler + Graph Overhead     : -0.0044 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,337 |       0.39 |       0.41 |       0.41 |       0.41 |
|         100 |     1.0 ms |               99,859 |       0.30 |       0.66 |       0.67 |       0.67 |
|         500 |     2.2 ms |              231,740 |       1.16 |       1.75 |       1.83 |       1.85 |
|        1000 |     4.2 ms |              236,997 |       2.16 |       3.42 |       3.62 |       3.67 |
|        5000 |    21.8 ms |              228,920 |      11.69 |      14.49 |      14.50 |      14.52 |
|       10000 |    39.2 ms |              255,385 |      20.85 |      30.52 |      30.63 |      30.72 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.13 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 81.30 MB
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
| 1 CPU + 1 IO  |       2 |   46.8 ms |            213,781 |    21.23 |    35.76 |    36.67 |    37.15 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   43.4 ms |            230,173 |    21.04 |    33.60 |    34.48 |    34.79 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   36.7 ms |            272,317 |    16.63 |    28.01 |    28.66 |    28.91 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   35.5 ms |            281,542 |    16.83 |    27.92 |    28.11 |    28.14 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 102.0 ms
  • Peak Throughput Rate       : 245,038 ops/sec
  • Latency Distribution       : p50: 49.84ms | p90: 80.89ms | p99: 82.34ms | p99.9: 82.44ms | Max: 82.44ms
  • Memory (RSS)               : Baseline: 108.2 MB | Peak: 128.8 MB | Cooldown: 65.1 MB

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
|        1000 |    9.3 ms |            107,638 |     4.27 |     6.25 |     7.39 |       7.48 |     7.48 |
|        5000 |   28.6 ms |            174,576 |    12.94 |    17.69 |    18.82 |      18.88 |    18.88 |
|       10000 |   57.9 ms |            172,800 |    28.43 |    44.15 |    47.87 |      47.89 |    47.89 |
|       25000 |  105.9 ms |            236,088 |    53.38 |    73.05 |    76.76 |      76.86 |    76.87 |
|       50000 |  201.2 ms |            248,551 |   102.91 |   148.25 |   161.09 |     161.15 |   161.20 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   15.6 ms |             64,278 |     9.08 |    11.85 |    13.70 |      13.83 |    13.83 |
|        5000 |   51.1 ms |             97,865 |    25.16 |    38.44 |    39.82 |      39.87 |    39.87 |
|       10000 |  110.0 ms |             90,916 |    60.72 |    94.06 |    98.05 |      98.24 |    98.25 |
|       25000 |  290.1 ms |             86,168 |   150.11 |   251.62 |   269.38 |     269.56 |   269.57 |
|       50000 |  502.3 ms |             99,537 |   259.26 |   420.48 |   451.31 |     452.14 |   452.43 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   21.9 ms |             45,693 |    11.34 |    17.95 |    20.37 |      20.63 |    20.63 |
|        5000 |  108.3 ms |             46,179 |    48.12 |    89.20 |   103.24 |     104.70 |   104.83 |
|       10000 |  211.5 ms |             47,279 |   100.60 |   178.16 |   204.02 |     206.45 |   206.70 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 207.3 MB
  • Settled Cooldown RSS   : 172.0 MB (Clean GC release)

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
| Yatta     |      46,694 |     1.00x |     8% | 2.03ms | 3.69ms | 4.91ms |
| Raw Bun   |      35,140 |     0.75x |     8% | 2.42ms | 4.99ms | 5.13ms |
| Hono      |      43,197 |     0.93x |     9% | 2.14ms | 4.29ms | 4.96ms |
| Elysia    |      37,409 |     0.80x |     5% | 2.32ms | 4.49ms | 5.23ms |
| Express   |      20,635 |     0.44x |     2% | 4.40ms | 8.42ms | 9.73ms |
| Fastify   |      28,582 |     0.61x |     5% | 3.14ms | 6.08ms | 7.49ms |
| Koa       |      22,549 |     0.48x |     4% | 4.05ms | 7.89ms | 9.23ms |

  Yatta dispatch adds about -7.0µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
