# Yatta Benchmarks

> Last run: `2026-12-28T18:04:46Z` · commit [`7b69b90`](https://github.com/psrockstar098/yatta.js/commit/7b69b90a347d350c170fadb311ed40670fb68017) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 62.4 ms
  • End-to-End Runtime Task Cost    : 0.0320 ms/op
  • Peak RSS Memory        : 172.4 MB
  • RSS Heap Memory             : 71.77 MB
  • Raw Worker IPC Round-Trip      : 0.0204 ms/op
  • Scheduler + Graph Overhead     : 0.0116 ms/op
  • Settled Cooldown RSS   : 139.9 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.48 MB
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
| Yatta     |      78,321 |     1.00x |    10% | 1.42ms | 2.20ms | 2.58ms |
| Raw Bun   |      99,811 |     1.27x |     8% | 1.14ms | 1.37ms | 2.16ms |
| Hono      |      85,034 |     1.09x |     5% | 1.30ms | 1.99ms | 2.42ms |
| Elysia    |      94,458 |     1.21x |    21% | 1.19ms | 1.47ms | 2.25ms |
| Express   |      39,054 |     0.50x |    10% | 2.69ms | 4.42ms | 5.70ms |
| Fastify   |      50,602 |     0.65x |     9% | 2.09ms | 3.47ms | 4.11ms |
| Koa       |      40,172 |     0.51x |     2% | 2.60ms | 4.22ms | 5.31ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               13,147 |       0.35 |       0.37 |       0.37 |       0.37 |
|         100 |     0.5 ms |              186,593 |       0.24 |       0.42 |       0.46 |       0.46 |
|         500 |     2.1 ms |              236,806 |       0.74 |       1.19 |       1.21 |       1.21 |
|        1000 |     2.9 ms |              344,816 |       1.61 |       2.44 |       2.57 |       2.60 |
|        5000 |    17.3 ms |              288,202 |       8.99 |      10.66 |      11.54 |      11.57 |
|       10000 |    36.8 ms |              272,014 |      17.74 |      26.18 |      27.22 |      27.24 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.2 ms |            108,243 |     5.73 |     6.97 |     8.06 |       8.24 |     8.24 |
|        5000 |   18.3 ms |            272,935 |     8.88 |     9.90 |    10.10 |      10.11 |    10.11 |
|       10000 |   34.7 ms |            287,919 |    18.36 |    23.59 |    24.06 |      24.07 |    24.07 |
|       25000 |   57.6 ms |            434,324 |    27.78 |    35.24 |    36.37 |      37.11 |    37.11 |
|       50000 |   98.3 ms |            508,778 |    56.37 |    66.78 |    70.19 |      70.30 |    70.32 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.5 ms |            153,141 |     2.75 |     3.79 |     4.35 |       4.70 |     4.70 |
|        5000 |   17.5 ms |            286,316 |     8.82 |    12.02 |    12.59 |      12.60 |    12.60 |
|       10000 |   43.6 ms |            229,239 |    25.77 |    33.84 |    35.78 |      35.94 |    35.94 |
|       25000 |  101.5 ms |            246,410 |    52.30 |    81.97 |    86.86 |      87.07 |    87.07 |
|       50000 |  202.7 ms |            246,621 |   100.47 |   158.89 |   168.64 |     168.98 |   169.11 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   20.0 ms |             50,083 |    11.20 |    17.12 |    18.74 |      19.04 |    19.04 |
|        5000 |   82.7 ms |             60,458 |    41.28 |    71.66 |    79.48 |      80.21 |    80.32 |
|       10000 |  182.5 ms |             54,782 |    85.91 |   157.17 |   175.47 |     178.03 |   178.28 |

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
  • Raw Worker IPC Round-Trip      : 0.0204 ms/op
  • End-to-End Runtime Task Cost    : 0.0320 ms/op
  • Scheduler + Graph Overhead     : 0.0116 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               13,147 |       0.35 |       0.37 |       0.37 |       0.37 |
|         100 |     0.5 ms |              186,593 |       0.24 |       0.42 |       0.46 |       0.46 |
|         500 |     2.1 ms |              236,806 |       0.74 |       1.19 |       1.21 |       1.21 |
|        1000 |     2.9 ms |              344,816 |       1.61 |       2.44 |       2.57 |       2.60 |
|        5000 |    17.3 ms |              288,202 |       8.99 |      10.66 |      11.54 |      11.57 |
|       10000 |    36.8 ms |              272,014 |      17.74 |      26.18 |      27.22 |      27.24 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.14 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 71.77 MB
  • V8/JSC Heap Used             : 13.48 MB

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
| 1 CPU + 1 IO  |       2 |   48.9 ms |            204,660 |    23.40 |    34.87 |    37.01 |    37.05 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   35.2 ms |            284,484 |    17.22 |    22.91 |    23.12 |    23.14 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   28.5 ms |            350,804 |    12.76 |    16.85 |    19.07 |    19.13 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   25.5 ms |            391,712 |    16.09 |    19.25 |    19.74 |    19.82 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 62.4 ms
  • Peak Throughput Rate       : 400,882 ops/sec
  • Latency Distribution       : p50: 29.48ms | p90: 46.26ms | p99: 46.90ms | p99.9: 46.93ms | Max: 46.93ms
  • Memory (RSS)               : Baseline: 92.9 MB | Peak: 110.9 MB | Cooldown: 83.1 MB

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
|        1000 |    9.2 ms |            108,243 |     5.73 |     6.97 |     8.06 |       8.24 |     8.24 |
|        5000 |   18.3 ms |            272,935 |     8.88 |     9.90 |    10.10 |      10.11 |    10.11 |
|       10000 |   34.7 ms |            287,919 |    18.36 |    23.59 |    24.06 |      24.07 |    24.07 |
|       25000 |   57.6 ms |            434,324 |    27.78 |    35.24 |    36.37 |      37.11 |    37.11 |
|       50000 |   98.3 ms |            508,778 |    56.37 |    66.78 |    70.19 |      70.30 |    70.32 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.5 ms |            153,141 |     2.75 |     3.79 |     4.35 |       4.70 |     4.70 |
|        5000 |   17.5 ms |            286,316 |     8.82 |    12.02 |    12.59 |      12.60 |    12.60 |
|       10000 |   43.6 ms |            229,239 |    25.77 |    33.84 |    35.78 |      35.94 |    35.94 |
|       25000 |  101.5 ms |            246,410 |    52.30 |    81.97 |    86.86 |      87.07 |    87.07 |
|       50000 |  202.7 ms |            246,621 |   100.47 |   158.89 |   168.64 |     168.98 |   169.11 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   20.0 ms |             50,083 |    11.20 |    17.12 |    18.74 |      19.04 |    19.04 |
|        5000 |   82.7 ms |             60,458 |    41.28 |    71.66 |    79.48 |      80.21 |    80.32 |
|       10000 |  182.5 ms |             54,782 |    85.91 |   157.17 |   175.47 |     178.03 |   178.28 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 172.4 MB
  • Settled Cooldown RSS   : 139.9 MB (Clean GC release)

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
| Yatta     |      78,321 |     1.00x |    10% | 1.42ms | 2.20ms | 2.58ms |
| Raw Bun   |      99,811 |     1.27x |     8% | 1.14ms | 1.37ms | 2.16ms |
| Hono      |      85,034 |     1.09x |     5% | 1.30ms | 1.99ms | 2.42ms |
| Elysia    |      94,458 |     1.21x |    21% | 1.19ms | 1.47ms | 2.25ms |
| Express   |      39,054 |     0.50x |    10% | 2.69ms | 4.42ms | 5.70ms |
| Fastify   |      50,602 |     0.65x |     9% | 2.09ms | 3.47ms | 4.11ms |
| Koa       |      40,172 |     0.51x |     2% | 2.60ms | 4.22ms | 5.31ms |

  Yatta dispatch adds about 2.7µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 21%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
