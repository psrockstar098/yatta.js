# Yatta Benchmarks

> Last run: `2026-12-28T07:05:56Z` · commit [`cfd5c8e`](https://github.com/psrockstar098/yatta.js/commit/cfd5c8e4d4877c418e59e5e0da004dcce685bc80) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 70.7 ms
  • End-to-End Runtime Task Cost    : 0.0371 ms/op
  • Peak RSS Memory        : 134.8 MB
  • RSS Heap Memory             : 65.29 MB
  • Raw Worker IPC Round-Trip      : 0.0254 ms/op
  • Scheduler + Graph Overhead     : 0.0117 ms/op
  • Settled Cooldown RSS   : 59.7 MB (Clean GC release)
  • V8/JSC Heap Used             : 8.92 MB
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
| Yatta     |      54,991 |     1.00x |    32% | 1.97ms | 2.52ms | 3.77ms |
| Raw Bun   |      67,271 |     1.22x |    37% | 1.52ms | 2.56ms | 3.53ms |
| Hono      |      59,162 |     1.08x |    11% | 1.84ms | 2.35ms | 3.42ms |
| Elysia    |      69,045 |     1.26x |     5% | 1.57ms | 2.10ms | 2.79ms |
| Express   |      28,019 |     0.51x |    14% | 3.63ms | 6.54ms | 7.63ms |
| Fastify   |      40,416 |     0.73x |     9% | 2.49ms | 4.81ms | 5.47ms |
| Koa       |      29,380 |     0.53x |     6% | 3.46ms | 5.98ms | 7.02ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               11,919 |       0.44 |       0.47 |       0.47 |       0.47 |
|         100 |     1.1 ms |               91,450 |       0.41 |       0.66 |       0.67 |       0.67 |
|         500 |     2.6 ms |              191,726 |       1.13 |       1.42 |       1.49 |       1.55 |
|        1000 |     3.6 ms |              277,334 |       1.89 |       2.85 |       3.01 |       3.07 |
|        5000 |    26.6 ms |              188,284 |      15.10 |      17.86 |      18.09 |      18.12 |
|       10000 |    35.2 ms |              283,711 |      17.06 |      25.79 |      25.98 |      26.04 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   10.4 ms |             96,456 |     6.54 |     7.62 |     8.99 |       9.11 |     9.11 |
|        5000 |   20.3 ms |            246,250 |    10.07 |    11.75 |    11.97 |      12.02 |    12.02 |
|       10000 |   38.5 ms |            259,840 |    17.28 |    25.67 |    26.81 |      26.90 |    26.90 |
|       25000 |   76.3 ms |            327,812 |    37.92 |    54.41 |    57.85 |      57.92 |    57.92 |
|       50000 |  146.7 ms |            340,943 |    74.07 |   104.02 |   110.93 |     111.22 |   111.22 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.6 ms |            130,855 |     3.40 |     4.15 |     4.80 |       4.91 |     4.91 |
|        5000 |   22.6 ms |            220,994 |    12.66 |    17.19 |    17.71 |      17.76 |    17.77 |
|       10000 |   36.6 ms |            273,521 |    16.82 |    30.04 |    31.00 |      31.04 |    31.05 |
|       25000 |  114.4 ms |            218,499 |    60.26 |    92.01 |    95.90 |      95.91 |    95.91 |
|       50000 |  181.8 ms |            274,965 |    92.58 |   146.83 |   156.82 |     158.02 |   158.15 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   23.8 ms |             42,049 |    13.14 |    20.97 |    22.69 |      22.95 |    22.95 |
|        5000 |   97.4 ms |             51,321 |    49.73 |    84.81 |    92.73 |      94.26 |    94.41 |
|       10000 |  198.1 ms |             50,478 |    99.96 |   173.91 |   192.15 |     194.14 |   194.37 |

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
  • Raw Worker IPC Round-Trip      : 0.0254 ms/op
  • End-to-End Runtime Task Cost    : 0.0371 ms/op
  • Scheduler + Graph Overhead     : 0.0117 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               11,919 |       0.44 |       0.47 |       0.47 |       0.47 |
|         100 |     1.1 ms |               91,450 |       0.41 |       0.66 |       0.67 |       0.67 |
|         500 |     2.6 ms |              191,726 |       1.13 |       1.42 |       1.49 |       1.55 |
|        1000 |     3.6 ms |              277,334 |       1.89 |       2.85 |       3.01 |       3.07 |
|        5000 |    26.6 ms |              188,284 |      15.10 |      17.86 |      18.09 |      18.12 |
|       10000 |    35.2 ms |              283,711 |      17.06 |      25.79 |      25.98 |      26.04 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 65.29 MB
  • V8/JSC Heap Used             : 8.92 MB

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
| 1 CPU + 1 IO  |       2 |   47.6 ms |            210,065 |    23.59 |    34.49 |    36.60 |    37.97 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   35.2 ms |            283,691 |    17.92 |    26.62 |    27.35 |    27.97 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   25.0 ms |            399,904 |    11.44 |    18.09 |    18.36 |    18.39 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   24.7 ms |            404,889 |    12.63 |    18.87 |    19.07 |    19.09 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 70.7 ms
  • Peak Throughput Rate       : 353,496 ops/sec
  • Latency Distribution       : p50: 33.54ms | p90: 54.06ms | p99: 54.74ms | p99.9: 54.75ms | Max: 54.75ms
  • Memory (RSS)               : Baseline: 99.1 MB | Peak: 112.1 MB | Cooldown: 82.9 MB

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
|        1000 |   10.4 ms |             96,456 |     6.54 |     7.62 |     8.99 |       9.11 |     9.11 |
|        5000 |   20.3 ms |            246,250 |    10.07 |    11.75 |    11.97 |      12.02 |    12.02 |
|       10000 |   38.5 ms |            259,840 |    17.28 |    25.67 |    26.81 |      26.90 |    26.90 |
|       25000 |   76.3 ms |            327,812 |    37.92 |    54.41 |    57.85 |      57.92 |    57.92 |
|       50000 |  146.7 ms |            340,943 |    74.07 |   104.02 |   110.93 |     111.22 |   111.22 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.6 ms |            130,855 |     3.40 |     4.15 |     4.80 |       4.91 |     4.91 |
|        5000 |   22.6 ms |            220,994 |    12.66 |    17.19 |    17.71 |      17.76 |    17.77 |
|       10000 |   36.6 ms |            273,521 |    16.82 |    30.04 |    31.00 |      31.04 |    31.05 |
|       25000 |  114.4 ms |            218,499 |    60.26 |    92.01 |    95.90 |      95.91 |    95.91 |
|       50000 |  181.8 ms |            274,965 |    92.58 |   146.83 |   156.82 |     158.02 |   158.15 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   23.8 ms |             42,049 |    13.14 |    20.97 |    22.69 |      22.95 |    22.95 |
|        5000 |   97.4 ms |             51,321 |    49.73 |    84.81 |    92.73 |      94.26 |    94.41 |
|       10000 |  198.1 ms |             50,478 |    99.96 |   173.91 |   192.15 |     194.14 |   194.37 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 134.8 MB
  • Settled Cooldown RSS   : 59.7 MB (Clean GC release)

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
| Yatta     |      54,991 |     1.00x |    32% | 1.97ms | 2.52ms | 3.77ms |
| Raw Bun   |      67,271 |     1.22x |    37% | 1.52ms | 2.56ms | 3.53ms |
| Hono      |      59,162 |     1.08x |    11% | 1.84ms | 2.35ms | 3.42ms |
| Elysia    |      69,045 |     1.26x |     5% | 1.57ms | 2.10ms | 2.79ms |
| Express   |      28,019 |     0.51x |    14% | 3.63ms | 6.54ms | 7.63ms |
| Fastify   |      40,416 |     0.73x |     9% | 2.49ms | 4.81ms | 5.47ms |
| Koa       |      29,380 |     0.53x |     6% | 3.46ms | 5.98ms | 7.02ms |

  Yatta vs Raw Bun gap (22%) is inside run-to-run spread (Yatta 32%, Raw 37%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 37%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
