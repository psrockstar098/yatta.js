# Yatta Benchmarks

> Last run: `2026-12-21T03:36:10Z` · commit [`d2a6656`](https://github.com/psrockstar098/yatta.js/commit/d2a6656465496a400ee6b68eeb65bfd87e1d7440) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 51.2 ms
  • End-to-End Runtime Task Cost    : 0.0274 ms/op
  • Peak RSS Memory        : 149.2 MB
  • RSS Heap Memory             : 65.23 MB
  • Raw Worker IPC Round-Trip      : 0.0228 ms/op
  • Scheduler + Graph Overhead     : 0.0046 ms/op
  • Settled Cooldown RSS   : 117.9 MB (Clean GC release)
  • V8/JSC Heap Used             : 9.01 MB
  • Worker Fleet Event Loop Lag : 10.15 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      92,643 |     1.00x |     7% | 1.15ms | 1.82ms | 2.06ms |
| Raw Bun   |     120,161 |     1.30x |    10% | 0.90ms | 1.20ms | 1.80ms |
| Hono      |      96,865 |     1.05x |     8% | 1.11ms | 1.70ms | 2.06ms |
| Elysia    |     112,069 |     1.21x |    10% | 0.97ms | 1.40ms | 1.89ms |
| Express   |      45,204 |     0.49x |     8% | 2.14ms | 3.63ms | 4.47ms |
| Fastify   |      57,996 |     0.63x |    11% | 1.77ms | 2.90ms | 3.60ms |
| Koa       |      46,282 |     0.50x |    10% | 2.21ms | 3.49ms | 4.86ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,192 |       0.28 |       0.31 |       0.31 |       0.31 |
|         100 |     0.5 ms |              201,439 |       0.16 |       0.37 |       0.42 |       0.42 |
|         500 |     1.2 ms |              424,883 |       0.52 |       0.91 |       0.98 |       1.00 |
|        1000 |     2.2 ms |              454,749 |       1.09 |       1.69 |       1.83 |       1.86 |
|        5000 |    14.0 ms |              357,508 |       8.53 |      10.19 |      10.33 |      10.34 |
|       10000 |    23.2 ms |              431,577 |      12.53 |      16.83 |      16.96 |      17.03 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.0 ms |            142,640 |     2.71 |     4.40 |     5.99 |       6.06 |     6.06 |
|        5000 |   17.0 ms |            294,310 |     7.77 |     9.98 |    10.50 |      10.55 |    10.56 |
|       10000 |   27.5 ms |            363,693 |    11.35 |    17.10 |    17.23 |      17.28 |    17.29 |
|       25000 |   47.7 ms |            523,987 |    20.21 |    30.55 |    32.26 |      32.28 |    32.28 |
|       50000 |   86.2 ms |            580,047 |    40.64 |    57.94 |    61.83 |      61.93 |    61.93 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.4 ms |            184,894 |     2.48 |     3.06 |     3.48 |       3.83 |     3.83 |
|        5000 |   14.9 ms |            335,502 |     7.45 |    11.29 |    11.58 |      11.59 |    11.59 |
|       10000 |   30.9 ms |            323,912 |    16.50 |    25.07 |    25.64 |      25.68 |    25.68 |
|       25000 |   86.2 ms |            289,919 |    40.54 |    66.37 |    70.95 |      71.17 |    71.17 |
|       50000 |  163.3 ms |            306,277 |    90.23 |   130.99 |   135.95 |     136.75 |   136.85 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   21.7 ms |             46,169 |    10.19 |    17.41 |    20.59 |      20.74 |    20.74 |
|        5000 |   86.3 ms |             57,971 |    44.05 |    76.23 |    82.91 |      83.66 |    83.75 |
|       10000 |  177.2 ms |             56,430 |    83.88 |   151.42 |   170.32 |     173.27 |   173.54 |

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
  • Raw Worker IPC Round-Trip      : 0.0228 ms/op
  • End-to-End Runtime Task Cost    : 0.0274 ms/op
  • Scheduler + Graph Overhead     : 0.0046 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,192 |       0.28 |       0.31 |       0.31 |       0.31 |
|         100 |     0.5 ms |              201,439 |       0.16 |       0.37 |       0.42 |       0.42 |
|         500 |     1.2 ms |              424,883 |       0.52 |       0.91 |       0.98 |       1.00 |
|        1000 |     2.2 ms |              454,749 |       1.09 |       1.69 |       1.83 |       1.86 |
|        5000 |    14.0 ms |              357,508 |       8.53 |      10.19 |      10.33 |      10.34 |
|       10000 |    23.2 ms |              431,577 |      12.53 |      16.83 |      16.96 |      17.03 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.15 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 65.23 MB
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
| 1 CPU + 1 IO  |       2 |   48.8 ms |            204,840 |    28.36 |    38.93 |    39.01 |    39.02 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   28.6 ms |            349,919 |    16.23 |    19.19 |    20.19 |    20.44 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   21.5 ms |            465,569 |     9.98 |    14.73 |    15.26 |    15.46 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   21.2 ms |            470,635 |     9.88 |    15.30 |    15.69 |    15.77 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 51.2 ms
  • Peak Throughput Rate       : 488,638 ops/sec
  • Latency Distribution       : p50: 22.55ms | p90: 36.97ms | p99: 37.47ms | p99.9: 37.55ms | Max: 37.56ms
  • Memory (RSS)               : Baseline: 94.4 MB | Peak: 107.7 MB | Cooldown: 54.5 MB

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
|        1000 |    7.0 ms |            142,640 |     2.71 |     4.40 |     5.99 |       6.06 |     6.06 |
|        5000 |   17.0 ms |            294,310 |     7.77 |     9.98 |    10.50 |      10.55 |    10.56 |
|       10000 |   27.5 ms |            363,693 |    11.35 |    17.10 |    17.23 |      17.28 |    17.29 |
|       25000 |   47.7 ms |            523,987 |    20.21 |    30.55 |    32.26 |      32.28 |    32.28 |
|       50000 |   86.2 ms |            580,047 |    40.64 |    57.94 |    61.83 |      61.93 |    61.93 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.4 ms |            184,894 |     2.48 |     3.06 |     3.48 |       3.83 |     3.83 |
|        5000 |   14.9 ms |            335,502 |     7.45 |    11.29 |    11.58 |      11.59 |    11.59 |
|       10000 |   30.9 ms |            323,912 |    16.50 |    25.07 |    25.64 |      25.68 |    25.68 |
|       25000 |   86.2 ms |            289,919 |    40.54 |    66.37 |    70.95 |      71.17 |    71.17 |
|       50000 |  163.3 ms |            306,277 |    90.23 |   130.99 |   135.95 |     136.75 |   136.85 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   21.7 ms |             46,169 |    10.19 |    17.41 |    20.59 |      20.74 |    20.74 |
|        5000 |   86.3 ms |             57,971 |    44.05 |    76.23 |    82.91 |      83.66 |    83.75 |
|       10000 |  177.2 ms |             56,430 |    83.88 |   151.42 |   170.32 |     173.27 |   173.54 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 149.2 MB
  • Settled Cooldown RSS   : 117.9 MB (Clean GC release)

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
| Yatta     |      92,643 |     1.00x |     7% | 1.15ms | 1.82ms | 2.06ms |
| Raw Bun   |     120,161 |     1.30x |    10% | 0.90ms | 1.20ms | 1.80ms |
| Hono      |      96,865 |     1.05x |     8% | 1.11ms | 1.70ms | 2.06ms |
| Elysia    |     112,069 |     1.21x |    10% | 0.97ms | 1.40ms | 1.89ms |
| Express   |      45,204 |     0.49x |     8% | 2.14ms | 3.63ms | 4.47ms |
| Fastify   |      57,996 |     0.63x |    11% | 1.77ms | 2.90ms | 3.60ms |
| Koa       |      46,282 |     0.50x |    10% | 2.21ms | 3.49ms | 4.86ms |

  Yatta dispatch adds about 2.5µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
