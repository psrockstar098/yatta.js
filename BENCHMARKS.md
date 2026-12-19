# Yatta Benchmarks

> Last run: `2026-12-19T14:44:48Z` · commit [`429c202`](https://github.com/psrockstar098/yatta.js/commit/429c2024552d57c5a8730952ac8625f4109a437a) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 51.4 ms
  • End-to-End Runtime Task Cost    : 0.0234 ms/op
  • Peak RSS Memory        : 177.1 MB
  • RSS Heap Memory             : 69.61 MB
  • Raw Worker IPC Round-Trip      : 0.0149 ms/op
  • Scheduler + Graph Overhead     : 0.0085 ms/op
  • Settled Cooldown RSS   : 58.4 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.49 MB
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
| Yatta     |      68,366 |     1.00x |     5% | 1.51ms | 2.19ms | 3.31ms |
| Raw Bun   |      56,756 |     0.83x |    21% | 1.65ms | 3.53ms | 3.65ms |
| Hono      |      72,045 |     1.05x |     5% | 1.47ms | 1.99ms | 2.74ms |
| Elysia    |      65,311 |     0.96x |    17% | 1.42ms | 3.31ms | 3.49ms |
| Express   |      44,180 |     0.65x |    11% | 2.36ms | 3.51ms | 4.01ms |
| Fastify   |      56,361 |     0.82x |    14% | 1.83ms | 2.81ms | 3.30ms |
| Koa       |      46,784 |     0.68x |    12% | 2.17ms | 3.31ms | 4.02ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               17,593 |       0.28 |       0.28 |       0.28 |       0.28 |
|         100 |     0.3 ms |              344,563 |       0.11 |       0.22 |       0.23 |       0.23 |
|         500 |     1.2 ms |              416,461 |       0.47 |       0.63 |       0.68 |       0.70 |
|        1000 |     1.9 ms |              519,458 |       0.82 |       1.24 |       1.27 |       1.32 |
|        5000 |    13.1 ms |              383,028 |       6.73 |       7.94 |       8.42 |       8.44 |
|       10000 |    24.3 ms |              411,555 |      10.67 |      14.65 |      17.75 |      17.77 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.2 ms |            236,507 |     1.61 |     2.57 |     3.19 |       3.29 |     3.29 |
|        5000 |   15.6 ms |            321,157 |     6.83 |     8.55 |     9.41 |       9.45 |     9.45 |
|       10000 |   28.1 ms |            356,304 |    13.01 |    17.43 |    19.03 |      19.05 |    19.05 |
|       25000 |   48.7 ms |            513,457 |    25.32 |    32.99 |    34.44 |      34.47 |    34.47 |
|       50000 |  107.4 ms |            465,711 |    49.32 |    79.82 |    87.13 |      87.16 |    87.16 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.9 ms |            170,211 |     1.82 |     2.97 |     3.05 |       3.07 |     3.07 |
|        5000 |   14.3 ms |            350,110 |     7.07 |    10.14 |    10.50 |      10.51 |    10.53 |
|       10000 |   29.0 ms |            344,702 |    15.49 |    20.21 |    21.21 |      21.31 |    21.32 |
|       25000 |   93.4 ms |            267,722 |    49.09 |    77.22 |    80.86 |      81.02 |    81.05 |
|       50000 |  165.0 ms |            303,041 |    84.93 |   133.09 |   140.58 |     140.89 |   140.95 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   23.0 ms |             43,453 |    11.16 |    19.55 |    21.90 |      22.16 |    22.16 |
|        5000 |   64.8 ms |             77,141 |    34.03 |    56.56 |    61.68 |      62.79 |    62.88 |
|       10000 |  144.2 ms |             69,363 |    74.74 |   124.75 |   138.72 |     140.95 |   141.16 |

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
  • Raw Worker IPC Round-Trip      : 0.0149 ms/op
  • End-to-End Runtime Task Cost    : 0.0234 ms/op
  • Scheduler + Graph Overhead     : 0.0085 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               17,593 |       0.28 |       0.28 |       0.28 |       0.28 |
|         100 |     0.3 ms |              344,563 |       0.11 |       0.22 |       0.23 |       0.23 |
|         500 |     1.2 ms |              416,461 |       0.47 |       0.63 |       0.68 |       0.70 |
|        1000 |     1.9 ms |              519,458 |       0.82 |       1.24 |       1.27 |       1.32 |
|        5000 |    13.1 ms |              383,028 |       6.73 |       7.94 |       8.42 |       8.44 |
|       10000 |    24.3 ms |              411,555 |      10.67 |      14.65 |      17.75 |      17.77 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.61 MB
  • V8/JSC Heap Used             : 13.49 MB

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
| 1 CPU + 1 IO  |       2 |   34.2 ms |            292,396 |    16.00 |    22.19 |    22.73 |    22.89 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   24.5 ms |            408,746 |    12.56 |    17.78 |    17.90 |    17.96 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   20.6 ms |            486,584 |     9.44 |    15.05 |    15.85 |    15.98 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   18.7 ms |            535,918 |     9.04 |    13.69 |    13.71 |    13.72 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 51.4 ms
  • Peak Throughput Rate       : 486,490 ops/sec
  • Latency Distribution       : p50: 25.17ms | p90: 39.32ms | p99: 39.83ms | p99.9: 39.96ms | Max: 39.97ms
  • Memory (RSS)               : Baseline: 96.7 MB | Peak: 111.3 MB | Cooldown: 83.5 MB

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
|        1000 |    4.2 ms |            236,507 |     1.61 |     2.57 |     3.19 |       3.29 |     3.29 |
|        5000 |   15.6 ms |            321,157 |     6.83 |     8.55 |     9.41 |       9.45 |     9.45 |
|       10000 |   28.1 ms |            356,304 |    13.01 |    17.43 |    19.03 |      19.05 |    19.05 |
|       25000 |   48.7 ms |            513,457 |    25.32 |    32.99 |    34.44 |      34.47 |    34.47 |
|       50000 |  107.4 ms |            465,711 |    49.32 |    79.82 |    87.13 |      87.16 |    87.16 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.9 ms |            170,211 |     1.82 |     2.97 |     3.05 |       3.07 |     3.07 |
|        5000 |   14.3 ms |            350,110 |     7.07 |    10.14 |    10.50 |      10.51 |    10.53 |
|       10000 |   29.0 ms |            344,702 |    15.49 |    20.21 |    21.21 |      21.31 |    21.32 |
|       25000 |   93.4 ms |            267,722 |    49.09 |    77.22 |    80.86 |      81.02 |    81.05 |
|       50000 |  165.0 ms |            303,041 |    84.93 |   133.09 |   140.58 |     140.89 |   140.95 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   23.0 ms |             43,453 |    11.16 |    19.55 |    21.90 |      22.16 |    22.16 |
|        5000 |   64.8 ms |             77,141 |    34.03 |    56.56 |    61.68 |      62.79 |    62.88 |
|       10000 |  144.2 ms |             69,363 |    74.74 |   124.75 |   138.72 |     140.95 |   141.16 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 177.1 MB
  • Settled Cooldown RSS   : 58.4 MB (Clean GC release)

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
| Yatta     |      68,366 |     1.00x |     5% | 1.51ms | 2.19ms | 3.31ms |
| Raw Bun   |      56,756 |     0.83x |    21% | 1.65ms | 3.53ms | 3.65ms |
| Hono      |      72,045 |     1.05x |     5% | 1.47ms | 1.99ms | 2.74ms |
| Elysia    |      65,311 |     0.96x |    17% | 1.42ms | 3.31ms | 3.49ms |
| Express   |      44,180 |     0.65x |    11% | 2.36ms | 3.51ms | 4.01ms |
| Fastify   |      56,361 |     0.82x |    14% | 1.83ms | 2.81ms | 3.30ms |
| Koa       |      46,784 |     0.68x |    12% | 2.17ms | 3.31ms | 4.02ms |

  Yatta vs Raw Bun gap (17%) is inside run-to-run spread (Yatta 5%, Raw 21%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 21%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
