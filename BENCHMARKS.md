# Yatta Benchmarks

> Last run: `2026-12-28T19:16:59Z` · commit [`b7839ce`](https://github.com/psrockstar098/yatta.js/commit/b7839ceb461d651d296ed4b8b05d4d269e01de0f) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 65.3 ms
  • End-to-End Runtime Task Cost    : 0.0230 ms/op
  • Peak RSS Memory        : 167.1 MB
  • RSS Heap Memory             : 69.95 MB
  • Raw Worker IPC Round-Trip      : 0.0179 ms/op
  • Scheduler + Graph Overhead     : 0.0051 ms/op
  • Settled Cooldown RSS   : 58.6 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.62 MB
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
| Yatta     |      77,268 |     1.00x |     4% | 1.41ms | 1.95ms | 2.32ms |
| Raw Bun   |      64,093 |     0.83x |    11% | 1.43ms | 3.05ms | 3.21ms |
| Hono      |      78,544 |     1.02x |     6% | 1.39ms | 1.96ms | 2.25ms |
| Elysia    |      74,097 |     0.96x |    27% | 1.29ms | 2.95ms | 3.11ms |
| Express   |      45,853 |     0.59x |    19% | 2.22ms | 3.70ms | 4.65ms |
| Fastify   |      60,095 |     0.78x |     9% | 1.75ms | 2.71ms | 3.20ms |
| Koa       |      49,342 |     0.64x |     8% | 2.07ms | 3.49ms | 4.34ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,246 |       0.31 |       0.31 |       0.31 |       0.31 |
|         100 |     0.6 ms |              174,097 |       0.17 |       0.35 |       0.38 |       0.38 |
|         500 |     1.4 ms |              356,113 |       0.67 |       1.06 |       1.12 |       1.14 |
|        1000 |     2.2 ms |              460,337 |       1.13 |       1.74 |       1.77 |       1.78 |
|        5000 |    17.2 ms |              290,008 |      10.19 |      13.18 |      13.32 |      13.34 |
|       10000 |    28.9 ms |              345,815 |      15.13 |      22.17 |      22.54 |      22.83 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.8 ms |            147,340 |     2.37 |     3.51 |     4.58 |       4.68 |     4.68 |
|        5000 |   18.9 ms |            265,147 |     8.04 |    11.96 |    12.24 |      12.25 |    12.25 |
|       10000 |   29.6 ms |            337,562 |    12.41 |    20.06 |    21.13 |      21.13 |    21.13 |
|       25000 |   61.5 ms |            406,263 |    30.68 |    45.84 |    48.23 |      48.24 |    48.25 |
|       50000 |  113.6 ms |            439,996 |    56.00 |    81.12 |    87.42 |      87.66 |    87.66 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.0 ms |            201,130 |     2.32 |     3.29 |     3.74 |       3.78 |     3.78 |
|        5000 |   22.5 ms |            221,781 |    12.75 |    17.36 |    17.64 |      17.64 |    17.64 |
|       10000 |   42.1 ms |            237,726 |    22.38 |    32.62 |    33.16 |      33.20 |    33.20 |
|       25000 |  101.5 ms |            246,284 |    51.15 |    80.77 |    86.35 |      86.44 |    86.45 |
|       50000 |  170.7 ms |            292,861 |    91.35 |   139.48 |   148.64 |     148.66 |   148.67 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   15.7 ms |             63,501 |     8.19 |    13.48 |    14.78 |      14.99 |    14.99 |
|        5000 |   69.1 ms |             72,391 |    36.46 |    60.81 |    66.87 |      67.57 |    67.65 |
|       10000 |  136.7 ms |             73,137 |    72.12 |   118.51 |   132.13 |     133.36 |   133.55 |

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
  • Raw Worker IPC Round-Trip      : 0.0179 ms/op
  • End-to-End Runtime Task Cost    : 0.0230 ms/op
  • Scheduler + Graph Overhead     : 0.0051 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,246 |       0.31 |       0.31 |       0.31 |       0.31 |
|         100 |     0.6 ms |              174,097 |       0.17 |       0.35 |       0.38 |       0.38 |
|         500 |     1.4 ms |              356,113 |       0.67 |       1.06 |       1.12 |       1.14 |
|        1000 |     2.2 ms |              460,337 |       1.13 |       1.74 |       1.77 |       1.78 |
|        5000 |    17.2 ms |              290,008 |      10.19 |      13.18 |      13.32 |      13.34 |
|       10000 |    28.9 ms |              345,815 |      15.13 |      22.17 |      22.54 |      22.83 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.14 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.95 MB
  • V8/JSC Heap Used             : 13.62 MB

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
| 1 CPU + 1 IO  |       2 |   48.0 ms |            208,276 |    21.84 |    34.68 |    37.88 |    37.95 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   44.2 ms |            226,101 |    25.26 |    37.06 |    37.32 |    37.35 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   31.4 ms |            318,568 |    17.65 |    23.95 |    24.43 |    24.66 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   23.5 ms |            425,683 |    11.02 |    18.31 |    18.34 |    18.37 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 65.3 ms
  • Peak Throughput Rate       : 382,692 ops/sec
  • Latency Distribution       : p50: 32.92ms | p90: 51.70ms | p99: 52.97ms | p99.9: 53.02ms | Max: 53.02ms
  • Memory (RSS)               : Baseline: 97.6 MB | Peak: 110.1 MB | Cooldown: 83.8 MB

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
|        1000 |    6.8 ms |            147,340 |     2.37 |     3.51 |     4.58 |       4.68 |     4.68 |
|        5000 |   18.9 ms |            265,147 |     8.04 |    11.96 |    12.24 |      12.25 |    12.25 |
|       10000 |   29.6 ms |            337,562 |    12.41 |    20.06 |    21.13 |      21.13 |    21.13 |
|       25000 |   61.5 ms |            406,263 |    30.68 |    45.84 |    48.23 |      48.24 |    48.25 |
|       50000 |  113.6 ms |            439,996 |    56.00 |    81.12 |    87.42 |      87.66 |    87.66 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.0 ms |            201,130 |     2.32 |     3.29 |     3.74 |       3.78 |     3.78 |
|        5000 |   22.5 ms |            221,781 |    12.75 |    17.36 |    17.64 |      17.64 |    17.64 |
|       10000 |   42.1 ms |            237,726 |    22.38 |    32.62 |    33.16 |      33.20 |    33.20 |
|       25000 |  101.5 ms |            246,284 |    51.15 |    80.77 |    86.35 |      86.44 |    86.45 |
|       50000 |  170.7 ms |            292,861 |    91.35 |   139.48 |   148.64 |     148.66 |   148.67 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   15.7 ms |             63,501 |     8.19 |    13.48 |    14.78 |      14.99 |    14.99 |
|        5000 |   69.1 ms |             72,391 |    36.46 |    60.81 |    66.87 |      67.57 |    67.65 |
|       10000 |  136.7 ms |             73,137 |    72.12 |   118.51 |   132.13 |     133.36 |   133.55 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 167.1 MB
  • Settled Cooldown RSS   : 58.6 MB (Clean GC release)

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
| Yatta     |      77,268 |     1.00x |     4% | 1.41ms | 1.95ms | 2.32ms |
| Raw Bun   |      64,093 |     0.83x |    11% | 1.43ms | 3.05ms | 3.21ms |
| Hono      |      78,544 |     1.02x |     6% | 1.39ms | 1.96ms | 2.25ms |
| Elysia    |      74,097 |     0.96x |    27% | 1.29ms | 2.95ms | 3.11ms |
| Express   |      45,853 |     0.59x |    19% | 2.22ms | 3.70ms | 4.65ms |
| Fastify   |      60,095 |     0.78x |     9% | 1.75ms | 2.71ms | 3.20ms |
| Koa       |      49,342 |     0.64x |     8% | 2.07ms | 3.49ms | 4.34ms |

  Yatta dispatch adds about -2.7µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 27%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
