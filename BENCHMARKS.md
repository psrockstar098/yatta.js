# Yatta Benchmarks

> Last run: `2026-12-29T13:45:54Z` · commit [`3a2114f`](https://github.com/psrockstar098/yatta.js/commit/3a2114f3ef24aa96514f4e7e0c44607ed6c9a4fa) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 73.4 ms
  • End-to-End Runtime Task Cost    : 0.0339 ms/op
  • Peak RSS Memory        : 139.2 MB
  • RSS Heap Memory             : 70.29 MB
  • Raw Worker IPC Round-Trip      : 0.0219 ms/op
  • Scheduler + Graph Overhead     : 0.0120 ms/op
  • Settled Cooldown RSS   : 109.3 MB (Clean GC release)
  • V8/JSC Heap Used             : 1.07 MB
  • Worker Fleet Event Loop Lag : 10.13 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      64,370 |     1.00x |    30% | 1.69ms | 2.13ms | 2.95ms |
| Raw Bun   |      63,655 |     0.99x |    26% | 1.49ms | 2.84ms | 3.65ms |
| Hono      |      62,578 |     0.97x |     3% | 1.75ms | 2.20ms | 2.72ms |
| Elysia    |      66,091 |     1.03x |    19% | 1.53ms | 2.66ms | 3.46ms |
| Express   |      28,822 |     0.45x |    17% | 3.38ms | 6.33ms | 7.16ms |
| Fastify   |      42,290 |     0.66x |    25% | 2.41ms | 3.93ms | 5.53ms |
| Koa       |      29,565 |     0.46x |    14% | 3.39ms | 6.22ms | 7.11ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               13,305 |       0.37 |       0.39 |       0.39 |       0.39 |
|         100 |     0.6 ms |              159,528 |       0.24 |       0.52 |       0.58 |       0.58 |
|         500 |     1.8 ms |              273,801 |       0.87 |       1.46 |       1.54 |       1.56 |
|        1000 |     3.1 ms |              318,743 |       1.36 |       2.12 |       2.29 |       2.34 |
|        5000 |    17.7 ms |              282,157 |       9.64 |      11.70 |      11.82 |      11.84 |
|       10000 |    37.2 ms |              269,021 |      18.04 |      26.72 |      26.96 |      27.03 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   13.9 ms |             72,111 |     7.36 |    10.48 |    12.52 |      12.65 |    12.65 |
|        5000 |   22.0 ms |            227,631 |     9.68 |    11.16 |    12.76 |      13.45 |    13.64 |
|       10000 |   38.2 ms |            261,820 |    17.51 |    29.10 |    29.87 |      29.88 |    29.88 |
|       25000 |   71.9 ms |            347,863 |    37.32 |    52.37 |    54.06 |      54.09 |    54.09 |
|       50000 |  137.2 ms |            364,322 |    72.81 |   102.05 |   107.47 |     107.62 |   107.70 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.5 ms |            153,690 |     3.16 |     4.59 |     5.18 |       5.24 |     5.24 |
|        5000 |   19.1 ms |            261,329 |     9.31 |    13.39 |    13.69 |      13.70 |    13.70 |
|       10000 |   41.4 ms |            241,430 |    23.98 |    32.64 |    33.41 |      33.67 |    33.69 |
|       25000 |  114.4 ms |            218,510 |    56.53 |    96.25 |    99.80 |      99.94 |    99.94 |
|       50000 |  178.6 ms |            279,885 |    88.70 |   141.55 |   152.69 |     153.59 |   153.73 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   23.3 ms |             42,897 |    12.45 |    20.48 |    22.18 |      22.51 |    22.51 |
|        5000 |   97.3 ms |             51,392 |    49.81 |    84.87 |    92.84 |      94.41 |    94.57 |
|       10000 |  192.4 ms |             51,967 |   100.57 |   171.01 |   187.25 |     188.75 |   189.06 |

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
  • Raw Worker IPC Round-Trip      : 0.0219 ms/op
  • End-to-End Runtime Task Cost    : 0.0339 ms/op
  • Scheduler + Graph Overhead     : 0.0120 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               13,305 |       0.37 |       0.39 |       0.39 |       0.39 |
|         100 |     0.6 ms |              159,528 |       0.24 |       0.52 |       0.58 |       0.58 |
|         500 |     1.8 ms |              273,801 |       0.87 |       1.46 |       1.54 |       1.56 |
|        1000 |     3.1 ms |              318,743 |       1.36 |       2.12 |       2.29 |       2.34 |
|        5000 |    17.7 ms |              282,157 |       9.64 |      11.70 |      11.82 |      11.84 |
|       10000 |    37.2 ms |              269,021 |      18.04 |      26.72 |      26.96 |      27.03 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.13 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 70.29 MB
  • V8/JSC Heap Used             : 1.07 MB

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
| 1 CPU + 1 IO  |       2 |   47.7 ms |            209,617 |    21.71 |    35.79 |    35.97 |    36.01 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   32.6 ms |            306,434 |    17.31 |    25.19 |    25.28 |    25.49 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   25.0 ms |            399,290 |    11.58 |    18.28 |    18.54 |    18.61 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   28.8 ms |            346,882 |    14.56 |    22.44 |    22.61 |    22.62 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 73.4 ms
  • Peak Throughput Rate       : 340,549 ops/sec
  • Latency Distribution       : p50: 39.52ms | p90: 55.96ms | p99: 56.60ms | p99.9: 56.74ms | Max: 56.76ms
  • Memory (RSS)               : Baseline: 98.6 MB | Peak: 111.1 MB | Cooldown: 84.3 MB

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
|        1000 |   13.9 ms |             72,111 |     7.36 |    10.48 |    12.52 |      12.65 |    12.65 |
|        5000 |   22.0 ms |            227,631 |     9.68 |    11.16 |    12.76 |      13.45 |    13.64 |
|       10000 |   38.2 ms |            261,820 |    17.51 |    29.10 |    29.87 |      29.88 |    29.88 |
|       25000 |   71.9 ms |            347,863 |    37.32 |    52.37 |    54.06 |      54.09 |    54.09 |
|       50000 |  137.2 ms |            364,322 |    72.81 |   102.05 |   107.47 |     107.62 |   107.70 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.5 ms |            153,690 |     3.16 |     4.59 |     5.18 |       5.24 |     5.24 |
|        5000 |   19.1 ms |            261,329 |     9.31 |    13.39 |    13.69 |      13.70 |    13.70 |
|       10000 |   41.4 ms |            241,430 |    23.98 |    32.64 |    33.41 |      33.67 |    33.69 |
|       25000 |  114.4 ms |            218,510 |    56.53 |    96.25 |    99.80 |      99.94 |    99.94 |
|       50000 |  178.6 ms |            279,885 |    88.70 |   141.55 |   152.69 |     153.59 |   153.73 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   23.3 ms |             42,897 |    12.45 |    20.48 |    22.18 |      22.51 |    22.51 |
|        5000 |   97.3 ms |             51,392 |    49.81 |    84.87 |    92.84 |      94.41 |    94.57 |
|       10000 |  192.4 ms |             51,967 |   100.57 |   171.01 |   187.25 |     188.75 |   189.06 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 139.2 MB
  • Settled Cooldown RSS   : 109.3 MB (Clean GC release)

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
| Yatta     |      64,370 |     1.00x |    30% | 1.69ms | 2.13ms | 2.95ms |
| Raw Bun   |      63,655 |     0.99x |    26% | 1.49ms | 2.84ms | 3.65ms |
| Hono      |      62,578 |     0.97x |     3% | 1.75ms | 2.20ms | 2.72ms |
| Elysia    |      66,091 |     1.03x |    19% | 1.53ms | 2.66ms | 3.46ms |
| Express   |      28,822 |     0.45x |    17% | 3.38ms | 6.33ms | 7.16ms |
| Fastify   |      42,290 |     0.66x |    25% | 2.41ms | 3.93ms | 5.53ms |
| Koa       |      29,565 |     0.46x |    14% | 3.39ms | 6.22ms | 7.11ms |

  Yatta vs Raw Bun gap (1%) is inside run-to-run spread (Yatta 30%, Raw 26%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 30%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
