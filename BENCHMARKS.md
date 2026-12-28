# Yatta Benchmarks

> Last run: `2026-12-28T13:04:06Z` · commit [`42b9dad`](https://github.com/psrockstar098/yatta.js/commit/42b9dad73782bfa3caae54df04e381a0f742e72b) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 73.4 ms
  • End-to-End Runtime Task Cost    : 0.0286 ms/op
  • Peak RSS Memory        : 173.7 MB
  • RSS Heap Memory             : 65.39 MB
  • Raw Worker IPC Round-Trip      : 0.0273 ms/op
  • Scheduler + Graph Overhead     : 0.0013 ms/op
  • Settled Cooldown RSS   : 59.0 MB (Clean GC release)
  • V8/JSC Heap Used             : 9.01 MB
  • Worker Fleet Event Loop Lag : 10.16 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      67,610 |     1.00x |    29% | 1.69ms | 2.28ms | 2.88ms |
| Raw Bun   |      90,003 |     1.33x |    27% | 1.26ms | 1.56ms | 2.31ms |
| Hono      |      74,617 |     1.10x |    10% | 1.55ms | 1.88ms | 2.55ms |
| Elysia    |      83,351 |     1.23x |     6% | 1.33ms | 2.13ms | 2.41ms |
| Express   |      32,984 |     0.49x |     5% | 3.20ms | 5.13ms | 6.19ms |
| Fastify   |      46,448 |     0.69x |     4% | 2.31ms | 3.76ms | 4.38ms |
| Koa       |      33,941 |     0.50x |     7% | 3.09ms | 4.97ms | 6.49ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               13,720 |       0.35 |       0.37 |       0.37 |       0.37 |
|         100 |     0.6 ms |              166,465 |       0.20 |       0.35 |       0.39 |       0.39 |
|         500 |     1.5 ms |              325,503 |       0.74 |       1.24 |       1.33 |       1.36 |
|        1000 |     3.1 ms |              326,343 |       1.52 |       2.44 |       2.60 |       2.63 |
|        5000 |    17.9 ms |              279,940 |      10.35 |      11.89 |      11.93 |      12.00 |
|       10000 |    36.3 ms |              275,545 |      17.39 |      26.95 |      29.12 |      29.17 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   11.5 ms |             87,023 |     4.21 |     8.82 |     9.98 |      10.42 |    10.42 |
|        5000 |   22.5 ms |            222,029 |    10.55 |    12.58 |    12.88 |      12.88 |    12.88 |
|       10000 |   34.1 ms |            293,619 |    15.18 |    23.99 |    24.65 |      24.67 |    24.67 |
|       25000 |   71.9 ms |            347,596 |    34.57 |    47.87 |    50.69 |      50.82 |    50.83 |
|       50000 |  112.3 ms |            445,138 |    64.10 |    77.65 |    81.79 |      81.97 |    82.02 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.3 ms |            159,055 |     3.02 |     4.28 |     4.87 |       4.92 |     4.92 |
|        5000 |   19.6 ms |            255,298 |     8.93 |    12.67 |    13.40 |      13.54 |    13.56 |
|       10000 |   44.6 ms |            224,209 |    23.81 |    35.17 |    37.39 |      37.42 |    37.44 |
|       25000 |  104.3 ms |            239,744 |    53.39 |    85.62 |    90.58 |      90.60 |    90.63 |
|       50000 |  218.1 ms |            229,297 |   109.83 |   169.12 |   182.03 |     182.81 |   183.07 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   21.6 ms |             46,204 |    11.69 |    18.61 |    20.44 |      20.72 |    20.72 |
|        5000 |   90.3 ms |             55,342 |    46.84 |    77.93 |    86.81 |      88.15 |    88.24 |
|       10000 |  181.6 ms |             55,078 |    88.44 |   157.48 |   174.24 |     176.78 |   177.04 |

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
  • Raw Worker IPC Round-Trip      : 0.0273 ms/op
  • End-to-End Runtime Task Cost    : 0.0286 ms/op
  • Scheduler + Graph Overhead     : 0.0013 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               13,720 |       0.35 |       0.37 |       0.37 |       0.37 |
|         100 |     0.6 ms |              166,465 |       0.20 |       0.35 |       0.39 |       0.39 |
|         500 |     1.5 ms |              325,503 |       0.74 |       1.24 |       1.33 |       1.36 |
|        1000 |     3.1 ms |              326,343 |       1.52 |       2.44 |       2.60 |       2.63 |
|        5000 |    17.9 ms |              279,940 |      10.35 |      11.89 |      11.93 |      12.00 |
|       10000 |    36.3 ms |              275,545 |      17.39 |      26.95 |      29.12 |      29.17 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.16 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 65.39 MB
  • V8/JSC Heap Used             : 9.01 MB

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
| 1 CPU + 1 IO  |       2 |   56.9 ms |            175,752 |    27.06 |    38.24 |    40.59 |    40.64 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   33.3 ms |            300,012 |    18.56 |    24.68 |    24.82 |    24.93 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   29.1 ms |            343,631 |    14.87 |    21.88 |    22.38 |    22.50 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   27.1 ms |            368,393 |    15.21 |    21.16 |    21.21 |    21.22 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 73.4 ms
  • Peak Throughput Rate       : 340,807 ops/sec
  • Latency Distribution       : p50: 35.86ms | p90: 52.18ms | p99: 53.82ms | p99.9: 54.04ms | Max: 54.07ms
  • Memory (RSS)               : Baseline: 95.9 MB | Peak: 108.8 MB | Cooldown: 82.0 MB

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
|        1000 |   11.5 ms |             87,023 |     4.21 |     8.82 |     9.98 |      10.42 |    10.42 |
|        5000 |   22.5 ms |            222,029 |    10.55 |    12.58 |    12.88 |      12.88 |    12.88 |
|       10000 |   34.1 ms |            293,619 |    15.18 |    23.99 |    24.65 |      24.67 |    24.67 |
|       25000 |   71.9 ms |            347,596 |    34.57 |    47.87 |    50.69 |      50.82 |    50.83 |
|       50000 |  112.3 ms |            445,138 |    64.10 |    77.65 |    81.79 |      81.97 |    82.02 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.3 ms |            159,055 |     3.02 |     4.28 |     4.87 |       4.92 |     4.92 |
|        5000 |   19.6 ms |            255,298 |     8.93 |    12.67 |    13.40 |      13.54 |    13.56 |
|       10000 |   44.6 ms |            224,209 |    23.81 |    35.17 |    37.39 |      37.42 |    37.44 |
|       25000 |  104.3 ms |            239,744 |    53.39 |    85.62 |    90.58 |      90.60 |    90.63 |
|       50000 |  218.1 ms |            229,297 |   109.83 |   169.12 |   182.03 |     182.81 |   183.07 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   21.6 ms |             46,204 |    11.69 |    18.61 |    20.44 |      20.72 |    20.72 |
|        5000 |   90.3 ms |             55,342 |    46.84 |    77.93 |    86.81 |      88.15 |    88.24 |
|       10000 |  181.6 ms |             55,078 |    88.44 |   157.48 |   174.24 |     176.78 |   177.04 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 173.7 MB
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
| Yatta     |      67,610 |     1.00x |    29% | 1.69ms | 2.28ms | 2.88ms |
| Raw Bun   |      90,003 |     1.33x |    27% | 1.26ms | 1.56ms | 2.31ms |
| Hono      |      74,617 |     1.10x |    10% | 1.55ms | 1.88ms | 2.55ms |
| Elysia    |      83,351 |     1.23x |     6% | 1.33ms | 2.13ms | 2.41ms |
| Express   |      32,984 |     0.49x |     5% | 3.20ms | 5.13ms | 6.19ms |
| Fastify   |      46,448 |     0.69x |     4% | 2.31ms | 3.76ms | 4.38ms |
| Koa       |      33,941 |     0.50x |     7% | 3.09ms | 4.97ms | 6.49ms |

  Yatta dispatch adds about 3.7µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 29%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
