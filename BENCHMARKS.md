# Yatta Benchmarks

> Last run: `2026-12-28T03:25:08Z` · commit [`9f3d4f6`](https://github.com/psrockstar098/yatta.js/commit/9f3d4f60598ebdae3050261353cf4acf581b9ffe) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 59.2 ms
  • End-to-End Runtime Task Cost    : 0.0247 ms/op
  • Peak RSS Memory        : 165.0 MB
  • RSS Heap Memory             : 69.91 MB
  • Raw Worker IPC Round-Trip      : 0.0219 ms/op
  • Scheduler + Graph Overhead     : 0.0028 ms/op
  • Settled Cooldown RSS   : 125.9 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.65 MB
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
| Yatta     |      78,298 |     1.00x |     5% | 1.40ms | 1.92ms | 2.27ms |
| Raw Bun   |      64,659 |     0.83x |    20% | 1.43ms | 3.07ms | 3.13ms |
| Hono      |      77,990 |     1.00x |     4% | 1.34ms | 1.92ms | 3.04ms |
| Elysia    |      66,649 |     0.85x |    40% | 1.39ms | 3.03ms | 3.24ms |
| Express   |      46,465 |     0.59x |    22% | 2.22ms | 3.44ms | 4.66ms |
| Fastify   |      59,985 |     0.77x |     8% | 1.75ms | 2.74ms | 3.35ms |
| Koa       |      48,383 |     0.62x |     8% | 2.14ms | 3.49ms | 4.45ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               15,907 |       0.27 |       0.29 |       0.29 |       0.29 |
|         100 |     0.7 ms |              139,598 |       0.24 |       0.45 |       0.47 |       0.47 |
|         500 |     1.7 ms |              288,205 |       1.04 |       1.50 |       1.55 |       1.58 |
|        1000 |     2.1 ms |              484,464 |       1.07 |       1.63 |       1.66 |       1.67 |
|        5000 |    17.8 ms |              280,764 |      10.26 |      12.62 |      12.84 |      12.87 |
|       10000 |    24.6 ms |              406,956 |      12.61 |      18.21 |      18.69 |      18.76 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.7 ms |            148,590 |     3.24 |     4.17 |     5.33 |       5.43 |     5.43 |
|        5000 |   17.5 ms |            285,195 |     7.89 |     9.90 |    10.27 |      10.36 |    10.37 |
|       10000 |   32.7 ms |            305,785 |    15.48 |    22.82 |    24.56 |      24.57 |    24.57 |
|       25000 |   57.9 ms |            431,905 |    31.23 |    40.87 |    42.73 |      42.84 |    42.86 |
|       50000 |  112.9 ms |            442,966 |    65.42 |    84.04 |    87.02 |      87.09 |    87.16 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.1 ms |            196,383 |     2.47 |     3.57 |     3.97 |       4.21 |     4.21 |
|        5000 |   16.8 ms |            297,019 |     8.30 |    12.29 |    12.71 |      12.74 |    12.74 |
|       10000 |   40.2 ms |            248,889 |    22.07 |    33.84 |    34.79 |      34.80 |    34.80 |
|       25000 |  106.6 ms |            234,525 |    50.71 |    89.30 |    93.70 |      93.79 |    93.80 |
|       50000 |  202.8 ms |            246,581 |   102.82 |   163.20 |   177.38 |     177.69 |   177.71 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.0 ms |             62,606 |     8.28 |    13.69 |    14.97 |      15.19 |    15.19 |
|        5000 |   61.4 ms |             81,370 |    32.62 |    51.31 |    58.55 |      59.66 |    59.75 |
|       10000 |  130.2 ms |             76,796 |    66.73 |   112.20 |   125.14 |     126.71 |   126.91 |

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
  • End-to-End Runtime Task Cost    : 0.0247 ms/op
  • Scheduler + Graph Overhead     : 0.0028 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               15,907 |       0.27 |       0.29 |       0.29 |       0.29 |
|         100 |     0.7 ms |              139,598 |       0.24 |       0.45 |       0.47 |       0.47 |
|         500 |     1.7 ms |              288,205 |       1.04 |       1.50 |       1.55 |       1.58 |
|        1000 |     2.1 ms |              484,464 |       1.07 |       1.63 |       1.66 |       1.67 |
|        5000 |    17.8 ms |              280,764 |      10.26 |      12.62 |      12.84 |      12.87 |
|       10000 |    24.6 ms |              406,956 |      12.61 |      18.21 |      18.69 |      18.76 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.13 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.91 MB
  • V8/JSC Heap Used             : 13.65 MB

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
| 1 CPU + 1 IO  |       2 |   38.0 ms |            263,113 |    21.22 |    26.98 |    27.38 |    27.48 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   28.2 ms |            354,563 |    16.56 |    21.12 |    21.32 |    21.34 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   21.6 ms |            462,792 |     8.96 |    15.39 |    16.21 |    16.33 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   22.9 ms |            437,620 |    10.69 |    17.74 |    17.80 |    17.83 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 59.2 ms
  • Peak Throughput Rate       : 422,443 ops/sec
  • Latency Distribution       : p50: 27.06ms | p90: 45.33ms | p99: 46.25ms | p99.9: 46.26ms | Max: 46.26ms
  • Memory (RSS)               : Baseline: 97.9 MB | Peak: 108.2 MB | Cooldown: 74.6 MB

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
|        1000 |    6.7 ms |            148,590 |     3.24 |     4.17 |     5.33 |       5.43 |     5.43 |
|        5000 |   17.5 ms |            285,195 |     7.89 |     9.90 |    10.27 |      10.36 |    10.37 |
|       10000 |   32.7 ms |            305,785 |    15.48 |    22.82 |    24.56 |      24.57 |    24.57 |
|       25000 |   57.9 ms |            431,905 |    31.23 |    40.87 |    42.73 |      42.84 |    42.86 |
|       50000 |  112.9 ms |            442,966 |    65.42 |    84.04 |    87.02 |      87.09 |    87.16 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.1 ms |            196,383 |     2.47 |     3.57 |     3.97 |       4.21 |     4.21 |
|        5000 |   16.8 ms |            297,019 |     8.30 |    12.29 |    12.71 |      12.74 |    12.74 |
|       10000 |   40.2 ms |            248,889 |    22.07 |    33.84 |    34.79 |      34.80 |    34.80 |
|       25000 |  106.6 ms |            234,525 |    50.71 |    89.30 |    93.70 |      93.79 |    93.80 |
|       50000 |  202.8 ms |            246,581 |   102.82 |   163.20 |   177.38 |     177.69 |   177.71 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.0 ms |             62,606 |     8.28 |    13.69 |    14.97 |      15.19 |    15.19 |
|        5000 |   61.4 ms |             81,370 |    32.62 |    51.31 |    58.55 |      59.66 |    59.75 |
|       10000 |  130.2 ms |             76,796 |    66.73 |   112.20 |   125.14 |     126.71 |   126.91 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 165.0 MB
  • Settled Cooldown RSS   : 125.9 MB (Clean GC release)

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
| Yatta     |      78,298 |     1.00x |     5% | 1.40ms | 1.92ms | 2.27ms |
| Raw Bun   |      64,659 |     0.83x |    20% | 1.43ms | 3.07ms | 3.13ms |
| Hono      |      77,990 |     1.00x |     4% | 1.34ms | 1.92ms | 3.04ms |
| Elysia    |      66,649 |     0.85x |    40% | 1.39ms | 3.03ms | 3.24ms |
| Express   |      46,465 |     0.59x |    22% | 2.22ms | 3.44ms | 4.66ms |
| Fastify   |      59,985 |     0.77x |     8% | 1.75ms | 2.74ms | 3.35ms |
| Koa       |      48,383 |     0.62x |     8% | 2.14ms | 3.49ms | 4.45ms |

  Yatta vs Raw Bun gap (17%) is inside run-to-run spread (Yatta 5%, Raw 20%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 40%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
