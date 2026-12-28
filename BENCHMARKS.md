# Yatta Benchmarks

> Last run: `2026-12-28T12:47:11Z` · commit [`2239c66`](https://github.com/psrockstar098/yatta.js/commit/2239c667efabbe8fcf13b8a2ad7f32dcb11ee7c0) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 52.4 ms
  • End-to-End Runtime Task Cost    : 0.0204 ms/op
  • Peak RSS Memory        : 172.2 MB
  • RSS Heap Memory             : 70.00 MB
  • Raw Worker IPC Round-Trip      : 0.0178 ms/op
  • Scheduler + Graph Overhead     : 0.0026 ms/op
  • Settled Cooldown RSS   : 59.0 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.59 MB
  • Worker Fleet Event Loop Lag : 10.09 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      83,680 |     1.00x |    31% | 1.17ms | 1.94ms | 2.82ms |
| Raw Bun   |      64,001 |     0.76x |    18% | 1.38ms | 2.79ms | 2.85ms |
| Hono      |      78,245 |     0.94x |    24% | 1.16ms | 2.74ms | 2.83ms |
| Elysia    |      65,918 |     0.79x |    18% | 1.35ms | 2.76ms | 2.90ms |
| Express   |      65,402 |     0.78x |     5% | 1.59ms | 2.22ms | 3.25ms |
| Fastify   |      77,638 |     0.93x |     2% | 1.35ms | 1.93ms | 2.34ms |
| Koa       |      66,725 |     0.80x |     3% | 1.51ms | 2.19ms | 2.95ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,590 |       0.48 |       0.51 |       0.51 |       0.51 |
|         100 |     1.1 ms |               89,060 |       0.33 |       1.04 |       1.06 |       1.06 |
|         500 |     1.1 ms |              459,892 |       0.57 |       0.82 |       0.86 |       0.87 |
|        1000 |     1.4 ms |              694,055 |       0.75 |       1.19 |       1.24 |       1.25 |
|        5000 |     9.7 ms |              514,967 |       5.72 |       6.84 |       6.95 |       6.97 |
|       10000 |    17.7 ms |              565,684 |       8.70 |      13.13 |      13.35 |      13.37 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.1 ms |            195,518 |     2.51 |     3.18 |     4.22 |       4.31 |     4.31 |
|        5000 |   15.6 ms |            320,461 |     7.07 |    10.39 |    10.43 |      10.45 |    10.45 |
|       10000 |   20.8 ms |            480,937 |     9.74 |    14.84 |    15.15 |      15.17 |    15.17 |
|       25000 |   45.8 ms |            546,392 |    24.88 |    34.17 |    35.47 |      35.50 |    35.51 |
|       50000 |   92.9 ms |            538,081 |    46.69 |    70.63 |    73.58 |      73.69 |    73.73 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.0 ms |            199,424 |     2.02 |     2.59 |     2.67 |       2.86 |     2.86 |
|        5000 |   10.9 ms |            458,026 |     6.59 |     8.20 |     8.48 |       8.56 |     8.57 |
|       10000 |   28.8 ms |            346,928 |    16.88 |    23.80 |    24.01 |      24.08 |    24.09 |
|       25000 |   76.4 ms |            327,169 |    39.84 |    64.18 |    67.46 |      67.52 |    67.54 |
|       50000 |  119.3 ms |            419,158 |    60.31 |    95.60 |   101.85 |     102.29 |   102.35 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   13.4 ms |             74,906 |     6.91 |    11.60 |    12.61 |      12.76 |    12.76 |
|        5000 |   61.5 ms |             81,249 |    31.91 |    53.98 |    59.00 |      59.91 |    59.99 |
|       10000 |  116.3 ms |             85,948 |    61.90 |   102.44 |   112.38 |     114.11 |   114.30 |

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
[1] Layer Overhead Decomposition (Micro-benchmarking 2,000 calls each):
  • Raw Worker IPC Round-Trip      : 0.0178 ms/op
  • End-to-End Runtime Task Cost    : 0.0204 ms/op
  • Scheduler + Graph Overhead     : 0.0026 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,590 |       0.48 |       0.51 |       0.51 |       0.51 |
|         100 |     1.1 ms |               89,060 |       0.33 |       1.04 |       1.06 |       1.06 |
|         500 |     1.1 ms |              459,892 |       0.57 |       0.82 |       0.86 |       0.87 |
|        1000 |     1.4 ms |              694,055 |       0.75 |       1.19 |       1.24 |       1.25 |
|        5000 |     9.7 ms |              514,967 |       5.72 |       6.84 |       6.95 |       6.97 |
|       10000 |    17.7 ms |              565,684 |       8.70 |      13.13 |      13.35 |      13.37 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.09 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 70.00 MB
  • V8/JSC Heap Used             : 13.59 MB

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
| 1 CPU + 1 IO  |       2 |   27.4 ms |            364,747 |    14.51 |    20.09 |    20.10 |    20.12 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   21.7 ms |            461,752 |     8.87 |    16.31 |    16.75 |    16.87 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   21.3 ms |            469,289 |    10.56 |    16.08 |    16.79 |    16.96 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   16.1 ms |            620,898 |     7.96 |    10.83 |    11.21 |    11.41 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 52.4 ms
  • Peak Throughput Rate       : 477,477 ops/sec
  • Latency Distribution       : p50: 26.75ms | p90: 40.07ms | p99: 40.47ms | p99.9: 40.48ms | Max: 40.49ms
  • Memory (RSS)               : Baseline: 98.5 MB | Peak: 108.3 MB | Cooldown: 81.4 MB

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
📊 [WORKLOAD 1] Zero-Delay FastPing (IPC & Scheduler Baseline):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.1 ms |            195,518 |     2.51 |     3.18 |     4.22 |       4.31 |     4.31 |
|        5000 |   15.6 ms |            320,461 |     7.07 |    10.39 |    10.43 |      10.45 |    10.45 |
|       10000 |   20.8 ms |            480,937 |     9.74 |    14.84 |    15.15 |      15.17 |    15.17 |
|       25000 |   45.8 ms |            546,392 |    24.88 |    34.17 |    35.47 |      35.50 |    35.51 |
|       50000 |   92.9 ms |            538,081 |    46.69 |    70.63 |    73.58 |      73.69 |    73.73 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.0 ms |            199,424 |     2.02 |     2.59 |     2.67 |       2.86 |     2.86 |
|        5000 |   10.9 ms |            458,026 |     6.59 |     8.20 |     8.48 |       8.56 |     8.57 |
|       10000 |   28.8 ms |            346,928 |    16.88 |    23.80 |    24.01 |      24.08 |    24.09 |
|       25000 |   76.4 ms |            327,169 |    39.84 |    64.18 |    67.46 |      67.52 |    67.54 |
|       50000 |  119.3 ms |            419,158 |    60.31 |    95.60 |   101.85 |     102.29 |   102.35 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   13.4 ms |             74,906 |     6.91 |    11.60 |    12.61 |      12.76 |    12.76 |
|        5000 |   61.5 ms |             81,249 |    31.91 |    53.98 |    59.00 |      59.91 |    59.99 |
|       10000 |  116.3 ms |             85,948 |    61.90 |   102.44 |   112.38 |     114.11 |   114.30 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 172.2 MB
  • Settled Cooldown RSS   : 59.0 MB (Clean GC release)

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
| Yatta     |      83,680 |     1.00x |    31% | 1.17ms | 1.94ms | 2.82ms |
| Raw Bun   |      64,001 |     0.76x |    18% | 1.38ms | 2.79ms | 2.85ms |
| Hono      |      78,245 |     0.94x |    24% | 1.16ms | 2.74ms | 2.83ms |
| Elysia    |      65,918 |     0.79x |    18% | 1.35ms | 2.76ms | 2.90ms |
| Express   |      65,402 |     0.78x |     5% | 1.59ms | 2.22ms | 3.25ms |
| Fastify   |      77,638 |     0.93x |     2% | 1.35ms | 1.93ms | 2.34ms |
| Koa       |      66,725 |     0.80x |     3% | 1.51ms | 2.19ms | 2.95ms |

  Yatta vs Raw Bun gap (24%) is inside run-to-run spread (Yatta 31%, Raw 18%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 31%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
