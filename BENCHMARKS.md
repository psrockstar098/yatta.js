# Yatta Benchmarks

> Last run: `2026-12-28T02:20:18Z` · commit [`11012cc`](https://github.com/psrockstar098/yatta.js/commit/11012ccfecacb21b300b324719fb21a511acb2c8) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 50.3 ms
  • End-to-End Runtime Task Cost    : 0.0086 ms/op
  • Peak RSS Memory        : 150.1 MB
  • RSS Heap Memory             : 65.31 MB
  • Raw Worker IPC Round-Trip      : 0.0077 ms/op
  • Scheduler + Graph Overhead     : 0.0009 ms/op
  • Settled Cooldown RSS   : 108.4 MB (Clean GC release)
  • V8/JSC Heap Used             : 8.86 MB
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
| Yatta     |     120,505 |     1.00x |     7% | 0.92ms | 1.30ms | 1.60ms |
| Raw Bun   |     142,145 |     1.18x |     5% | 0.79ms | 0.89ms | 1.44ms |
| Hono      |     126,797 |     1.05x |     7% | 0.89ms | 1.06ms | 1.52ms |
| Elysia    |     137,317 |     1.14x |     4% | 0.80ms | 1.10ms | 1.46ms |
| Express   |      67,569 |     0.56x |     3% | 1.51ms | 2.47ms | 3.71ms |
| Fastify   |      87,800 |     0.73x |    10% | 1.21ms | 2.03ms | 2.54ms |
| Koa       |      70,974 |     0.59x |     5% | 1.45ms | 2.34ms | 3.13ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               22,097 |       0.22 |       0.23 |       0.23 |       0.23 |
|         100 |     0.5 ms |              200,029 |       0.18 |       0.34 |       0.35 |       0.35 |
|         500 |     1.1 ms |              453,976 |       0.50 |       0.90 |       0.95 |       0.97 |
|        1000 |     1.7 ms |              596,011 |       0.84 |       1.34 |       1.37 |       1.38 |
|        5000 |    10.9 ms |              460,146 |       5.56 |       7.63 |       7.73 |       7.74 |
|       10000 |    21.4 ms |              466,413 |      10.71 |      16.30 |      16.84 |      16.90 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.3 ms |            187,625 |     2.51 |     2.99 |     3.41 |       3.60 |     3.60 |
|        5000 |   12.9 ms |            386,497 |     6.25 |     7.90 |     8.03 |       8.04 |     8.04 |
|       10000 |   22.8 ms |            439,239 |    12.82 |    15.57 |    16.01 |      16.13 |    16.13 |
|       25000 |   42.8 ms |            584,223 |    19.69 |    27.04 |    28.49 |      28.53 |    28.53 |
|       50000 |   77.7 ms |            643,568 |    35.17 |    53.53 |    58.28 |      58.34 |    58.36 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.9 ms |            257,690 |     1.78 |     2.40 |     2.62 |       2.65 |     2.65 |
|        5000 |   12.5 ms |            399,895 |     6.23 |     8.17 |     8.44 |       8.44 |     8.44 |
|       10000 |   23.3 ms |            429,149 |    10.95 |    18.19 |    18.49 |      18.60 |    18.61 |
|       25000 |   72.7 ms |            344,115 |    34.92 |    56.18 |    60.02 |      60.04 |    60.04 |
|       50000 |  149.0 ms |            335,602 |    74.11 |   119.40 |   127.56 |     128.20 |   128.36 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.7 ms |            103,528 |     5.41 |     8.19 |     8.82 |       8.96 |     8.96 |
|        5000 |   37.6 ms |            132,938 |    20.80 |    31.77 |    34.60 |      35.06 |    35.10 |
|       10000 |   77.7 ms |            128,672 |    35.83 |    63.35 |    74.38 |      75.01 |    75.08 |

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
  • Raw Worker IPC Round-Trip      : 0.0077 ms/op
  • End-to-End Runtime Task Cost    : 0.0086 ms/op
  • Scheduler + Graph Overhead     : 0.0009 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               22,097 |       0.22 |       0.23 |       0.23 |       0.23 |
|         100 |     0.5 ms |              200,029 |       0.18 |       0.34 |       0.35 |       0.35 |
|         500 |     1.1 ms |              453,976 |       0.50 |       0.90 |       0.95 |       0.97 |
|        1000 |     1.7 ms |              596,011 |       0.84 |       1.34 |       1.37 |       1.38 |
|        5000 |    10.9 ms |              460,146 |       5.56 |       7.63 |       7.73 |       7.74 |
|       10000 |    21.4 ms |              466,413 |      10.71 |      16.30 |      16.84 |      16.90 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.13 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 65.31 MB
  • V8/JSC Heap Used             : 8.86 MB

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
| 1 CPU + 1 IO  |       2 |   34.9 ms |            286,312 |    19.26 |    27.34 |    27.49 |    27.53 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   22.9 ms |            436,610 |    13.16 |    16.35 |    17.30 |    17.33 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   18.4 ms |            544,585 |     6.70 |    14.14 |    14.21 |    14.23 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   17.4 ms |            576,113 |     9.35 |    12.79 |    12.81 |    12.89 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 50.3 ms
  • Peak Throughput Rate       : 497,366 ops/sec
  • Latency Distribution       : p50: 22.35ms | p90: 37.89ms | p99: 38.66ms | p99.9: 38.72ms | Max: 38.72ms
  • Memory (RSS)               : Baseline: 96.7 MB | Peak: 111.0 MB | Cooldown: 74.6 MB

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
|        1000 |    5.3 ms |            187,625 |     2.51 |     2.99 |     3.41 |       3.60 |     3.60 |
|        5000 |   12.9 ms |            386,497 |     6.25 |     7.90 |     8.03 |       8.04 |     8.04 |
|       10000 |   22.8 ms |            439,239 |    12.82 |    15.57 |    16.01 |      16.13 |    16.13 |
|       25000 |   42.8 ms |            584,223 |    19.69 |    27.04 |    28.49 |      28.53 |    28.53 |
|       50000 |   77.7 ms |            643,568 |    35.17 |    53.53 |    58.28 |      58.34 |    58.36 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.9 ms |            257,690 |     1.78 |     2.40 |     2.62 |       2.65 |     2.65 |
|        5000 |   12.5 ms |            399,895 |     6.23 |     8.17 |     8.44 |       8.44 |     8.44 |
|       10000 |   23.3 ms |            429,149 |    10.95 |    18.19 |    18.49 |      18.60 |    18.61 |
|       25000 |   72.7 ms |            344,115 |    34.92 |    56.18 |    60.02 |      60.04 |    60.04 |
|       50000 |  149.0 ms |            335,602 |    74.11 |   119.40 |   127.56 |     128.20 |   128.36 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.7 ms |            103,528 |     5.41 |     8.19 |     8.82 |       8.96 |     8.96 |
|        5000 |   37.6 ms |            132,938 |    20.80 |    31.77 |    34.60 |      35.06 |    35.10 |
|       10000 |   77.7 ms |            128,672 |    35.83 |    63.35 |    74.38 |      75.01 |    75.08 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 150.1 MB
  • Settled Cooldown RSS   : 108.4 MB (Clean GC release)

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
| Yatta     |     120,505 |     1.00x |     7% | 0.92ms | 1.30ms | 1.60ms |
| Raw Bun   |     142,145 |     1.18x |     5% | 0.79ms | 0.89ms | 1.44ms |
| Hono      |     126,797 |     1.05x |     7% | 0.89ms | 1.06ms | 1.52ms |
| Elysia    |     137,317 |     1.14x |     4% | 0.80ms | 1.10ms | 1.46ms |
| Express   |      67,569 |     0.56x |     3% | 1.51ms | 2.47ms | 3.71ms |
| Fastify   |      87,800 |     0.73x |    10% | 1.21ms | 2.03ms | 2.54ms |
| Koa       |      70,974 |     0.59x |     5% | 1.45ms | 2.34ms | 3.13ms |

  Yatta dispatch adds about 1.3µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
