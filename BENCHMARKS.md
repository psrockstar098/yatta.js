# Yatta Benchmarks

> Last run: `2026-12-28T20:51:05Z` · commit [`b2818fc`](https://github.com/psrockstar098/yatta.js/commit/b2818fc0a5456ffd95a38db7d98d0bfe5ec6419f) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 46.9 ms
  • End-to-End Runtime Task Cost    : 0.0198 ms/op
  • Peak RSS Memory        : 181.0 MB
  • RSS Heap Memory             : 65.00 MB
  • Raw Worker IPC Round-Trip      : 0.0170 ms/op
  • Scheduler + Graph Overhead     : 0.0028 ms/op
  • Settled Cooldown RSS   : 58.8 MB (Clean GC release)
  • V8/JSC Heap Used             : 8.80 MB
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
| Yatta     |      84,414 |     1.00x |    10% | 1.26ms | 1.73ms | 2.28ms |
| Raw Bun   |      66,172 |     0.78x |    12% | 1.32ms | 2.85ms | 3.23ms |
| Hono      |      87,399 |     1.04x |    29% | 1.16ms | 1.74ms | 2.75ms |
| Elysia    |      76,924 |     0.91x |     7% | 1.14ms | 2.75ms | 3.08ms |
| Express   |      53,901 |     0.64x |    12% | 1.84ms | 2.93ms | 4.25ms |
| Fastify   |      66,856 |     0.79x |     5% | 1.54ms | 2.38ms | 3.07ms |
| Koa       |      58,934 |     0.70x |    11% | 1.70ms | 2.69ms | 3.36ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               18,144 |       0.27 |       0.28 |       0.28 |       0.28 |
|         100 |     0.5 ms |              207,727 |       0.17 |       0.24 |       0.25 |       0.25 |
|         500 |     1.1 ms |              473,414 |       0.49 |       0.66 |       0.70 |       0.73 |
|        1000 |     1.6 ms |              628,865 |       0.79 |       1.30 |       1.35 |       1.38 |
|        5000 |    10.6 ms |              469,766 |       6.58 |       7.74 |       7.85 |       7.87 |
|       10000 |    20.0 ms |              498,867 |      10.31 |      14.11 |      14.40 |      14.44 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.5 ms |            224,253 |     1.88 |     2.37 |     2.68 |       2.73 |     2.73 |
|        5000 |   14.0 ms |            357,021 |     5.89 |     9.59 |     9.78 |       9.84 |     9.84 |
|       10000 |   23.3 ms |            428,866 |     9.19 |    14.94 |    16.01 |      16.09 |    16.10 |
|       25000 |   44.0 ms |            567,707 |    21.80 |    31.04 |    34.51 |      34.53 |    34.54 |
|       50000 |   82.7 ms |            604,469 |    42.09 |    55.92 |    60.32 |      60.52 |    60.52 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.7 ms |            215,027 |     2.06 |     2.44 |     2.87 |       2.88 |     2.88 |
|        5000 |   14.0 ms |            356,763 |     6.53 |    10.95 |    11.27 |      11.27 |    11.28 |
|       10000 |   31.2 ms |            320,928 |    14.92 |    25.08 |    25.87 |      25.88 |    25.89 |
|       25000 |   75.5 ms |            330,998 |    39.34 |    62.25 |    65.81 |      65.93 |    65.96 |
|       50000 |  154.1 ms |            324,471 |    71.67 |   120.83 |   130.08 |     130.63 |   130.68 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   14.5 ms |             69,035 |     7.93 |    12.62 |    13.65 |      13.76 |    13.76 |
|        5000 |   52.9 ms |             94,594 |    27.43 |    46.78 |    50.92 |      51.36 |    51.43 |
|       10000 |  117.2 ms |             85,334 |    56.01 |   101.83 |   112.99 |     114.69 |   114.86 |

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
  • Raw Worker IPC Round-Trip      : 0.0170 ms/op
  • End-to-End Runtime Task Cost    : 0.0198 ms/op
  • Scheduler + Graph Overhead     : 0.0028 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               18,144 |       0.27 |       0.28 |       0.28 |       0.28 |
|         100 |     0.5 ms |              207,727 |       0.17 |       0.24 |       0.25 |       0.25 |
|         500 |     1.1 ms |              473,414 |       0.49 |       0.66 |       0.70 |       0.73 |
|        1000 |     1.6 ms |              628,865 |       0.79 |       1.30 |       1.35 |       1.38 |
|        5000 |    10.6 ms |              469,766 |       6.58 |       7.74 |       7.85 |       7.87 |
|       10000 |    20.0 ms |              498,867 |      10.31 |      14.11 |      14.40 |      14.44 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 65.00 MB
  • V8/JSC Heap Used             : 8.80 MB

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
| 1 CPU + 1 IO  |       2 |   28.5 ms |            350,850 |    16.14 |    21.02 |    21.12 |    21.15 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   23.3 ms |            429,934 |    13.52 |    17.46 |    17.50 |    17.52 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   17.0 ms |            587,520 |     7.50 |    12.20 |    13.03 |    13.20 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   21.3 ms |            469,697 |    11.11 |    15.47 |    15.79 |    15.79 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 46.9 ms
  • Peak Throughput Rate       : 532,793 ops/sec
  • Latency Distribution       : p50: 24.33ms | p90: 36.37ms | p99: 36.51ms | p99.9: 36.57ms | Max: 36.57ms
  • Memory (RSS)               : Baseline: 95.0 MB | Peak: 107.4 MB | Cooldown: 73.9 MB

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
|        1000 |    4.5 ms |            224,253 |     1.88 |     2.37 |     2.68 |       2.73 |     2.73 |
|        5000 |   14.0 ms |            357,021 |     5.89 |     9.59 |     9.78 |       9.84 |     9.84 |
|       10000 |   23.3 ms |            428,866 |     9.19 |    14.94 |    16.01 |      16.09 |    16.10 |
|       25000 |   44.0 ms |            567,707 |    21.80 |    31.04 |    34.51 |      34.53 |    34.54 |
|       50000 |   82.7 ms |            604,469 |    42.09 |    55.92 |    60.32 |      60.52 |    60.52 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.7 ms |            215,027 |     2.06 |     2.44 |     2.87 |       2.88 |     2.88 |
|        5000 |   14.0 ms |            356,763 |     6.53 |    10.95 |    11.27 |      11.27 |    11.28 |
|       10000 |   31.2 ms |            320,928 |    14.92 |    25.08 |    25.87 |      25.88 |    25.89 |
|       25000 |   75.5 ms |            330,998 |    39.34 |    62.25 |    65.81 |      65.93 |    65.96 |
|       50000 |  154.1 ms |            324,471 |    71.67 |   120.83 |   130.08 |     130.63 |   130.68 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   14.5 ms |             69,035 |     7.93 |    12.62 |    13.65 |      13.76 |    13.76 |
|        5000 |   52.9 ms |             94,594 |    27.43 |    46.78 |    50.92 |      51.36 |    51.43 |
|       10000 |  117.2 ms |             85,334 |    56.01 |   101.83 |   112.99 |     114.69 |   114.86 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 181.0 MB
  • Settled Cooldown RSS   : 58.8 MB (Clean GC release)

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
| Yatta     |      84,414 |     1.00x |    10% | 1.26ms | 1.73ms | 2.28ms |
| Raw Bun   |      66,172 |     0.78x |    12% | 1.32ms | 2.85ms | 3.23ms |
| Hono      |      87,399 |     1.04x |    29% | 1.16ms | 1.74ms | 2.75ms |
| Elysia    |      76,924 |     0.91x |     7% | 1.14ms | 2.75ms | 3.08ms |
| Express   |      53,901 |     0.64x |    12% | 1.84ms | 2.93ms | 4.25ms |
| Fastify   |      66,856 |     0.79x |     5% | 1.54ms | 2.38ms | 3.07ms |
| Koa       |      58,934 |     0.70x |    11% | 1.70ms | 2.69ms | 3.36ms |

  Yatta dispatch adds about -3.3µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 29%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
