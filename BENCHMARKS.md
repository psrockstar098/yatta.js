# Yatta Benchmarks

> Last run: `2026-12-19T14:32:16Z` · commit [`1f21b7e`](https://github.com/psrockstar098/yatta.js/commit/1f21b7ec8f682036142fadde6a8c39782a7e1fc0) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 94.7 ms
  • End-to-End Runtime Task Cost    : 0.0345 ms/op
  • Peak RSS Memory        : 232.2 MB
  • RSS Heap Memory             : 95.86 MB
  • Raw Worker IPC Round-Trip      : 0.0302 ms/op
  • Scheduler + Graph Overhead     : 0.0043 ms/op
  • Settled Cooldown RSS   : 76.3 MB (Clean GC release)
  • V8/JSC Heap Used             : 14.23 MB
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
| Yatta     |      60,293 |     1.00x |    11% | 1.71ms | 3.28ms | 3.53ms |
| Raw Bun   |      68,322 |     1.13x |     5% | 1.39ms | 2.50ms | 2.90ms |
| Hono      |      58,293 |     0.97x |    12% | 1.60ms | 2.98ms | 3.37ms |
| Elysia    |      66,408 |     1.10x |    34% | 1.50ms | 2.55ms | 3.04ms |
| Express   |      23,078 |     0.38x |     8% | 4.18ms | 7.91ms | 9.15ms |
| Fastify   |      32,932 |     0.55x |     9% | 2.95ms | 5.69ms | 6.77ms |
| Koa       |      25,387 |     0.42x |     7% | 3.68ms | 7.15ms | 8.28ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               13,706 |       0.36 |       0.39 |       0.39 |       0.39 |
|         100 |     0.6 ms |              159,579 |       0.22 |       0.38 |       0.42 |       0.42 |
|         500 |     1.9 ms |              265,058 |       0.90 |       1.42 |       1.53 |       1.56 |
|        1000 |     3.3 ms |              299,571 |       1.64 |       2.61 |       2.71 |       2.74 |
|        5000 |    21.7 ms |              230,243 |      11.79 |      13.91 |      14.05 |      14.11 |
|       10000 |    43.6 ms |              229,473 |      22.37 |      34.35 |      35.08 |      35.33 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.7 ms |            114,694 |     4.41 |     6.03 |     7.21 |       7.51 |     7.51 |
|        5000 |   22.2 ms |            225,211 |     9.08 |    14.50 |    15.00 |      15.04 |    15.04 |
|       10000 |   39.1 ms |            255,447 |    20.89 |    29.27 |    31.23 |      31.61 |    31.63 |
|       25000 |   89.1 ms |            280,462 |    46.79 |    61.90 |    65.03 |      65.08 |    65.09 |
|       50000 |  142.9 ms |            349,863 |    78.23 |    99.38 |   105.91 |     106.27 |   106.28 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   11.2 ms |             89,280 |     5.77 |     8.43 |     9.48 |       9.68 |     9.68 |
|        5000 |   41.8 ms |            119,627 |    23.93 |    33.66 |    34.69 |      34.75 |    34.76 |
|       10000 |   94.5 ms |            105,853 |    44.37 |    75.00 |    84.77 |      84.85 |    84.86 |
|       25000 |  246.6 ms |            101,374 |   122.38 |   208.85 |   223.69 |     224.15 |   224.16 |
|       50000 |  462.2 ms |            108,169 |   255.31 |   396.66 |   418.91 |     421.77 |   422.08 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   20.8 ms |             48,039 |    11.26 |    17.61 |    19.42 |      19.77 |    19.77 |
|        5000 |   91.8 ms |             54,444 |    48.77 |    81.18 |    87.78 |      89.21 |    89.33 |
|       10000 |  169.3 ms |             59,078 |    86.54 |   147.64 |   162.51 |     165.44 |   165.72 |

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
  • Raw Worker IPC Round-Trip      : 0.0302 ms/op
  • End-to-End Runtime Task Cost    : 0.0345 ms/op
  • Scheduler + Graph Overhead     : 0.0043 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               13,706 |       0.36 |       0.39 |       0.39 |       0.39 |
|         100 |     0.6 ms |              159,579 |       0.22 |       0.38 |       0.42 |       0.42 |
|         500 |     1.9 ms |              265,058 |       0.90 |       1.42 |       1.53 |       1.56 |
|        1000 |     3.3 ms |              299,571 |       1.64 |       2.61 |       2.71 |       2.74 |
|        5000 |    21.7 ms |              230,243 |      11.79 |      13.91 |      14.05 |      14.11 |
|       10000 |    43.6 ms |              229,473 |      22.37 |      34.35 |      35.08 |      35.33 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.14 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 95.86 MB
  • V8/JSC Heap Used             : 14.23 MB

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
| 1 CPU + 1 IO  |       2 |   48.0 ms |            208,360 |    21.64 |    33.08 |    33.91 |    34.40 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   41.6 ms |            240,334 |    22.50 |    29.02 |    29.99 |    30.08 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   32.1 ms |            311,199 |    16.58 |    25.61 |    25.87 |    25.91 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   36.0 ms |            277,643 |    18.76 |    25.97 |    27.02 |    27.08 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 94.7 ms
  • Peak Throughput Rate       : 264,019 ops/sec
  • Latency Distribution       : p50: 47.22ms | p90: 72.38ms | p99: 73.77ms | p99.9: 74.92ms | Max: 74.93ms
  • Memory (RSS)               : Baseline: 108.6 MB | Peak: 132.9 MB | Cooldown: 105.7 MB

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
|        1000 |    8.7 ms |            114,694 |     4.41 |     6.03 |     7.21 |       7.51 |     7.51 |
|        5000 |   22.2 ms |            225,211 |     9.08 |    14.50 |    15.00 |      15.04 |    15.04 |
|       10000 |   39.1 ms |            255,447 |    20.89 |    29.27 |    31.23 |      31.61 |    31.63 |
|       25000 |   89.1 ms |            280,462 |    46.79 |    61.90 |    65.03 |      65.08 |    65.09 |
|       50000 |  142.9 ms |            349,863 |    78.23 |    99.38 |   105.91 |     106.27 |   106.28 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   11.2 ms |             89,280 |     5.77 |     8.43 |     9.48 |       9.68 |     9.68 |
|        5000 |   41.8 ms |            119,627 |    23.93 |    33.66 |    34.69 |      34.75 |    34.76 |
|       10000 |   94.5 ms |            105,853 |    44.37 |    75.00 |    84.77 |      84.85 |    84.86 |
|       25000 |  246.6 ms |            101,374 |   122.38 |   208.85 |   223.69 |     224.15 |   224.16 |
|       50000 |  462.2 ms |            108,169 |   255.31 |   396.66 |   418.91 |     421.77 |   422.08 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   20.8 ms |             48,039 |    11.26 |    17.61 |    19.42 |      19.77 |    19.77 |
|        5000 |   91.8 ms |             54,444 |    48.77 |    81.18 |    87.78 |      89.21 |    89.33 |
|       10000 |  169.3 ms |             59,078 |    86.54 |   147.64 |   162.51 |     165.44 |   165.72 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 232.2 MB
  • Settled Cooldown RSS   : 76.3 MB (Clean GC release)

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
| Yatta     |      60,293 |     1.00x |    11% | 1.71ms | 3.28ms | 3.53ms |
| Raw Bun   |      68,322 |     1.13x |     5% | 1.39ms | 2.50ms | 2.90ms |
| Hono      |      58,293 |     0.97x |    12% | 1.60ms | 2.98ms | 3.37ms |
| Elysia    |      66,408 |     1.10x |    34% | 1.50ms | 2.55ms | 3.04ms |
| Express   |      23,078 |     0.38x |     8% | 4.18ms | 7.91ms | 9.15ms |
| Fastify   |      32,932 |     0.55x |     9% | 2.95ms | 5.69ms | 6.77ms |
| Koa       |      25,387 |     0.42x |     7% | 3.68ms | 7.15ms | 8.28ms |

  Yatta dispatch adds about 1.9µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 34%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
