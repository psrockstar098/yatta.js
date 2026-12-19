# Yatta Benchmarks

> Last run: `2026-12-19T19:30:15Z` · commit [`e7fb4d2`](https://github.com/psrockstar098/yatta.js/commit/e7fb4d2dc5c20d6edb550ddd297296e483ee1b4b) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 45.7 ms
  • End-to-End Runtime Task Cost    : 0.0098 ms/op
  • Peak RSS Memory        : 189.7 MB
  • RSS Heap Memory             : 65.39 MB
  • Raw Worker IPC Round-Trip      : 0.0100 ms/op
  • Scheduler + Graph Overhead     : -0.0002 ms/op
  • Settled Cooldown RSS   : 147.3 MB (Clean GC release)
  • V8/JSC Heap Used             : 8.93 MB
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)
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
| Yatta     |     116,121 |     1.00x |    15% | 0.95ms | 1.32ms | 1.66ms |
| Raw Bun   |     136,399 |     1.17x |     2% | 0.80ms | 1.10ms | 1.42ms |
| Hono      |     124,238 |     1.07x |     3% | 0.89ms | 1.21ms | 1.54ms |
| Elysia    |     134,671 |     1.16x |     2% | 0.82ms | 1.13ms | 1.47ms |
| Express   |      68,349 |     0.59x |     5% | 1.57ms | 2.34ms | 3.09ms |
| Fastify   |      89,123 |     0.77x |    11% | 1.20ms | 1.92ms | 2.61ms |
| Koa       |      70,308 |     0.61x |     9% | 1.50ms | 2.29ms | 3.24ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               18,341 |       0.26 |       0.27 |       0.27 |       0.27 |
|         100 |     0.4 ms |              280,592 |       0.13 |       0.24 |       0.25 |       0.25 |
|         500 |     1.2 ms |              418,703 |       0.59 |       0.95 |       0.99 |       1.03 |
|        1000 |     2.0 ms |              489,017 |       1.04 |       1.69 |       1.76 |       1.78 |
|        5000 |    12.4 ms |              403,067 |       7.14 |       8.71 |       8.84 |       8.87 |
|       10000 |    21.6 ms |              463,526 |      11.98 |      15.60 |      15.96 |      15.99 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.9 ms |            169,970 |     2.40 |     3.97 |     5.01 |       5.08 |     5.08 |
|        5000 |   14.9 ms |            335,901 |     7.74 |     8.46 |     9.83 |       9.85 |     9.85 |
|       10000 |   26.4 ms |            379,388 |    14.48 |    18.43 |    18.66 |      18.68 |    18.68 |
|       25000 |   45.1 ms |            554,521 |    19.44 |    29.32 |    31.01 |      31.12 |    31.12 |
|       50000 |   81.8 ms |            611,324 |    42.18 |    58.18 |    62.11 |      62.15 |    62.15 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.0 ms |            201,902 |     2.02 |     2.71 |     3.24 |       3.51 |     3.51 |
|        5000 |   14.4 ms |            346,560 |     7.31 |    10.99 |    11.31 |      11.31 |    11.31 |
|       10000 |   30.3 ms |            330,064 |    16.68 |    23.64 |    24.05 |      24.06 |    24.06 |
|       25000 |   69.3 ms |            360,904 |    37.69 |    56.06 |    59.36 |      59.56 |    59.56 |
|       50000 |  147.0 ms |            340,215 |    71.05 |   114.14 |   124.44 |     124.60 |   124.62 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.6 ms |            103,679 |     5.46 |     8.01 |     8.73 |       8.85 |     8.85 |
|        5000 |   36.7 ms |            136,106 |    18.36 |    31.42 |    34.75 |      35.31 |    35.37 |
|       10000 |   79.9 ms |            125,224 |    39.28 |    66.27 |    74.63 |      77.01 |    77.33 |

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
  • Raw Worker IPC Round-Trip      : 0.0100 ms/op
  • End-to-End Runtime Task Cost    : 0.0098 ms/op
  • Scheduler + Graph Overhead     : -0.0002 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               18,341 |       0.26 |       0.27 |       0.27 |       0.27 |
|         100 |     0.4 ms |              280,592 |       0.13 |       0.24 |       0.25 |       0.25 |
|         500 |     1.2 ms |              418,703 |       0.59 |       0.95 |       0.99 |       1.03 |
|        1000 |     2.0 ms |              489,017 |       1.04 |       1.69 |       1.76 |       1.78 |
|        5000 |    12.4 ms |              403,067 |       7.14 |       8.71 |       8.84 |       8.87 |
|       10000 |    21.6 ms |              463,526 |      11.98 |      15.60 |      15.96 |      15.99 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 65.39 MB
  • V8/JSC Heap Used             : 8.93 MB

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
| 1 CPU + 1 IO  |       2 |   30.5 ms |            327,600 |    15.58 |    21.55 |    22.09 |    22.10 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   22.9 ms |            436,094 |    12.94 |    15.37 |    15.71 |    15.71 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   18.4 ms |            544,133 |     9.16 |    12.29 |    12.71 |    12.85 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   17.6 ms |            567,848 |     8.27 |    13.51 |    13.64 |    13.66 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 45.7 ms
  • Peak Throughput Rate       : 547,117 ops/sec
  • Latency Distribution       : p50: 22.20ms | p90: 33.05ms | p99: 33.39ms | p99.9: 33.42ms | Max: 33.43ms
  • Memory (RSS)               : Baseline: 96.8 MB | Peak: 110.2 MB | Cooldown: 83.0 MB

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
|        1000 |    5.9 ms |            169,970 |     2.40 |     3.97 |     5.01 |       5.08 |     5.08 |
|        5000 |   14.9 ms |            335,901 |     7.74 |     8.46 |     9.83 |       9.85 |     9.85 |
|       10000 |   26.4 ms |            379,388 |    14.48 |    18.43 |    18.66 |      18.68 |    18.68 |
|       25000 |   45.1 ms |            554,521 |    19.44 |    29.32 |    31.01 |      31.12 |    31.12 |
|       50000 |   81.8 ms |            611,324 |    42.18 |    58.18 |    62.11 |      62.15 |    62.15 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.0 ms |            201,902 |     2.02 |     2.71 |     3.24 |       3.51 |     3.51 |
|        5000 |   14.4 ms |            346,560 |     7.31 |    10.99 |    11.31 |      11.31 |    11.31 |
|       10000 |   30.3 ms |            330,064 |    16.68 |    23.64 |    24.05 |      24.06 |    24.06 |
|       25000 |   69.3 ms |            360,904 |    37.69 |    56.06 |    59.36 |      59.56 |    59.56 |
|       50000 |  147.0 ms |            340,215 |    71.05 |   114.14 |   124.44 |     124.60 |   124.62 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.6 ms |            103,679 |     5.46 |     8.01 |     8.73 |       8.85 |     8.85 |
|        5000 |   36.7 ms |            136,106 |    18.36 |    31.42 |    34.75 |      35.31 |    35.37 |
|       10000 |   79.9 ms |            125,224 |    39.28 |    66.27 |    74.63 |      77.01 |    77.33 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 189.7 MB
  • Settled Cooldown RSS   : 147.3 MB (Clean GC release)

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
| Yatta     |     116,121 |     1.00x |    15% | 0.95ms | 1.32ms | 1.66ms |
| Raw Bun   |     136,399 |     1.17x |     2% | 0.80ms | 1.10ms | 1.42ms |
| Hono      |     124,238 |     1.07x |     3% | 0.89ms | 1.21ms | 1.54ms |
| Elysia    |     134,671 |     1.16x |     2% | 0.82ms | 1.13ms | 1.47ms |
| Express   |      68,349 |     0.59x |     5% | 1.57ms | 2.34ms | 3.09ms |
| Fastify   |      89,123 |     0.77x |    11% | 1.20ms | 1.92ms | 2.61ms |
| Koa       |      70,308 |     0.61x |     9% | 1.50ms | 2.29ms | 3.24ms |

  Yatta dispatch adds about 1.3µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
