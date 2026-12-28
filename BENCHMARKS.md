# Yatta Benchmarks

> Last run: `2026-12-28T01:30:17Z` · commit [`d8af720`](https://github.com/psrockstar098/yatta.js/commit/d8af72090e5bbe6403be769b01d64b9d762bed97) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 68.4 ms
  • End-to-End Runtime Task Cost    : 0.0351 ms/op
  • Peak RSS Memory        : 126.4 MB
  • RSS Heap Memory             : 70.08 MB
  • Raw Worker IPC Round-Trip      : 0.0240 ms/op
  • Scheduler + Graph Overhead     : 0.0111 ms/op
  • Settled Cooldown RSS   : 63.4 MB (Clean GC release)
  • V8/JSC Heap Used             : 1.07 MB
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      56,156 |     1.00x |     7% | 1.90ms | 2.57ms | 3.85ms |
| Raw Bun   |      67,918 |     1.21x |    32% | 1.54ms | 2.20ms | 3.54ms |
| Hono      |      59,621 |     1.06x |    17% | 1.84ms | 2.15ms | 2.85ms |
| Elysia    |      65,468 |     1.17x |    42% | 1.61ms | 2.35ms | 3.43ms |
| Express   |      27,285 |     0.49x |    13% | 3.76ms | 6.30ms | 7.81ms |
| Fastify   |      40,686 |     0.72x |     3% | 2.55ms | 3.75ms | 5.32ms |
| Koa       |      27,113 |     0.48x |     3% | 3.65ms | 6.66ms | 7.44ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,715 |       0.39 |       0.40 |       0.40 |       0.40 |
|         100 |     1.1 ms |               87,722 |       0.38 |       0.74 |       0.75 |       0.75 |
|         500 |     2.7 ms |              184,256 |       1.25 |       1.54 |       1.64 |       1.68 |
|        1000 |     4.4 ms |              226,242 |       1.90 |       2.65 |       2.78 |       2.82 |
|        5000 |    27.9 ms |              179,399 |      15.26 |      19.98 |      20.02 |      20.07 |
|       10000 |    43.9 ms |              227,600 |      21.89 |      32.90 |      33.54 |      33.71 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.4 ms |            106,448 |     3.79 |     6.27 |     7.97 |       8.42 |     8.42 |
|        5000 |   22.2 ms |            224,994 |    10.16 |    13.19 |    13.35 |      13.39 |    13.39 |
|       10000 |   40.8 ms |            245,012 |    18.98 |    31.63 |    32.71 |      32.72 |    32.72 |
|       25000 |   81.7 ms |            306,083 |    40.71 |    55.06 |    58.05 |      58.18 |    58.19 |
|       50000 |  164.8 ms |            303,386 |    75.09 |   124.90 |   135.97 |     136.23 |   136.25 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.1 ms |            122,868 |     3.53 |     4.96 |     5.68 |       5.95 |     5.95 |
|        5000 |   25.7 ms |            194,568 |    11.70 |    18.59 |    19.11 |      19.12 |    19.12 |
|       10000 |   48.8 ms |            204,730 |    24.53 |    38.70 |    39.27 |      39.42 |    39.47 |
|       25000 |  125.0 ms |            200,015 |    61.98 |   101.93 |   107.47 |     107.72 |   107.73 |
|       50000 |  185.1 ms |            270,074 |    90.72 |   147.65 |   158.43 |     158.88 |   158.91 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   23.4 ms |             42,709 |    12.29 |    20.39 |    22.13 |      22.52 |    22.52 |
|        5000 |  103.2 ms |             48,468 |    52.73 |    90.41 |    98.72 |      99.96 |   100.09 |
|       10000 |  199.7 ms |             50,073 |   100.43 |   176.69 |   193.59 |     195.41 |   195.75 |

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
  • Raw Worker IPC Round-Trip      : 0.0240 ms/op
  • End-to-End Runtime Task Cost    : 0.0351 ms/op
  • Scheduler + Graph Overhead     : 0.0111 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,715 |       0.39 |       0.40 |       0.40 |       0.40 |
|         100 |     1.1 ms |               87,722 |       0.38 |       0.74 |       0.75 |       0.75 |
|         500 |     2.7 ms |              184,256 |       1.25 |       1.54 |       1.64 |       1.68 |
|        1000 |     4.4 ms |              226,242 |       1.90 |       2.65 |       2.78 |       2.82 |
|        5000 |    27.9 ms |              179,399 |      15.26 |      19.98 |      20.02 |      20.07 |
|       10000 |    43.9 ms |              227,600 |      21.89 |      32.90 |      33.54 |      33.71 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 70.08 MB
  • V8/JSC Heap Used             : 1.07 MB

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
| 1 CPU + 1 IO  |       2 |   51.0 ms |            195,992 |    26.74 |    36.92 |    36.98 |    36.99 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   35.5 ms |            281,454 |    18.52 |    26.92 |    26.96 |    26.97 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   27.1 ms |            369,273 |    15.10 |    20.58 |    21.25 |    21.28 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   30.2 ms |            330,889 |    16.14 |    22.38 |    22.41 |    22.42 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 68.4 ms
  • Peak Throughput Rate       : 365,753 ops/sec
  • Latency Distribution       : p50: 30.65ms | p90: 51.87ms | p99: 52.42ms | p99.9: 52.50ms | Max: 52.50ms
  • Memory (RSS)               : Baseline: 96.2 MB | Peak: 108.7 MB | Cooldown: 82.2 MB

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
|        1000 |    9.4 ms |            106,448 |     3.79 |     6.27 |     7.97 |       8.42 |     8.42 |
|        5000 |   22.2 ms |            224,994 |    10.16 |    13.19 |    13.35 |      13.39 |    13.39 |
|       10000 |   40.8 ms |            245,012 |    18.98 |    31.63 |    32.71 |      32.72 |    32.72 |
|       25000 |   81.7 ms |            306,083 |    40.71 |    55.06 |    58.05 |      58.18 |    58.19 |
|       50000 |  164.8 ms |            303,386 |    75.09 |   124.90 |   135.97 |     136.23 |   136.25 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.1 ms |            122,868 |     3.53 |     4.96 |     5.68 |       5.95 |     5.95 |
|        5000 |   25.7 ms |            194,568 |    11.70 |    18.59 |    19.11 |      19.12 |    19.12 |
|       10000 |   48.8 ms |            204,730 |    24.53 |    38.70 |    39.27 |      39.42 |    39.47 |
|       25000 |  125.0 ms |            200,015 |    61.98 |   101.93 |   107.47 |     107.72 |   107.73 |
|       50000 |  185.1 ms |            270,074 |    90.72 |   147.65 |   158.43 |     158.88 |   158.91 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   23.4 ms |             42,709 |    12.29 |    20.39 |    22.13 |      22.52 |    22.52 |
|        5000 |  103.2 ms |             48,468 |    52.73 |    90.41 |    98.72 |      99.96 |   100.09 |
|       10000 |  199.7 ms |             50,073 |   100.43 |   176.69 |   193.59 |     195.41 |   195.75 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 126.4 MB
  • Settled Cooldown RSS   : 63.4 MB (Clean GC release)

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
| Yatta     |      56,156 |     1.00x |     7% | 1.90ms | 2.57ms | 3.85ms |
| Raw Bun   |      67,918 |     1.21x |    32% | 1.54ms | 2.20ms | 3.54ms |
| Hono      |      59,621 |     1.06x |    17% | 1.84ms | 2.15ms | 2.85ms |
| Elysia    |      65,468 |     1.17x |    42% | 1.61ms | 2.35ms | 3.43ms |
| Express   |      27,285 |     0.49x |    13% | 3.76ms | 6.30ms | 7.81ms |
| Fastify   |      40,686 |     0.72x |     3% | 2.55ms | 3.75ms | 5.32ms |
| Koa       |      27,113 |     0.48x |     3% | 3.65ms | 6.66ms | 7.44ms |

  Yatta vs Raw Bun gap (21%) is inside run-to-run spread (Yatta 7%, Raw 32%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 42%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
