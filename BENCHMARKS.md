# Yatta Benchmarks

> Last run: `2026-12-28T12:53:19Z` · commit [`8de2e35`](https://github.com/psrockstar098/yatta.js/commit/8de2e35e62a6939eccb8cf9fd5fa5ce9cf64ac88) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 60.1 ms
  • End-to-End Runtime Task Cost    : 0.0355 ms/op
  • Peak RSS Memory        : 125.3 MB
  • RSS Heap Memory             : 71.81 MB
  • Raw Worker IPC Round-Trip      : 0.0181 ms/op
  • Scheduler + Graph Overhead     : 0.0174 ms/op
  • Settled Cooldown RSS   : 64.9 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.79 MB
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
| Yatta     |      80,407 |     1.00x |     5% | 1.42ms | 1.86ms | 2.36ms |
| Raw Bun   |     100,418 |     1.25x |    30% | 1.12ms | 1.45ms | 2.15ms |
| Hono      |      86,103 |     1.07x |    22% | 1.31ms | 1.83ms | 2.30ms |
| Elysia    |      95,927 |     1.19x |     6% | 1.18ms | 1.48ms | 2.24ms |
| Express   |      39,164 |     0.49x |     3% | 2.63ms | 4.29ms | 5.66ms |
| Fastify   |      53,446 |     0.66x |     6% | 2.08ms | 3.27ms | 3.74ms |
| Koa       |      40,915 |     0.51x |     9% | 2.57ms | 4.12ms | 4.88ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,105 |       0.37 |       0.39 |       0.39 |       0.39 |
|         100 |     0.6 ms |              165,092 |       0.29 |       0.35 |       0.39 |       0.39 |
|         500 |     1.6 ms |              315,559 |       0.71 |       1.19 |       1.22 |       1.27 |
|        1000 |     2.5 ms |              392,488 |       1.23 |       2.04 |       2.12 |       2.14 |
|        5000 |    20.4 ms |              245,465 |      13.98 |      15.39 |      15.88 |      15.93 |
|       10000 |    42.4 ms |              235,782 |      20.60 |      31.00 |      31.30 |      33.82 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   10.1 ms |             99,137 |     4.21 |     5.05 |     5.47 |       5.93 |     5.93 |
|        5000 |   19.7 ms |            253,503 |     9.53 |    11.11 |    13.61 |      13.70 |    13.74 |
|       10000 |   34.4 ms |            290,830 |    16.78 |    24.22 |    24.74 |      24.88 |    24.90 |
|       25000 |   62.2 ms |            402,135 |    30.51 |    42.34 |    44.23 |      44.29 |    44.30 |
|       50000 |  105.9 ms |            472,059 |    55.53 |    73.25 |    77.56 |      77.60 |    77.61 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.6 ms |            131,314 |     3.04 |     4.05 |     4.65 |       5.05 |     5.05 |
|        5000 |   15.3 ms |            326,017 |     7.00 |    10.29 |    11.25 |      11.39 |    11.39 |
|       10000 |   42.2 ms |            237,148 |    23.62 |    32.92 |    34.85 |      35.01 |    35.02 |
|       25000 |  104.1 ms |            240,100 |    55.34 |    86.65 |    91.25 |      91.31 |    91.32 |
|       50000 |  180.2 ms |            277,503 |    98.59 |   139.61 |   147.68 |     147.91 |   147.92 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   21.9 ms |             45,627 |    11.71 |    19.22 |    20.86 |      21.02 |    21.02 |
|        5000 |   92.9 ms |             53,848 |    50.40 |    82.29 |    89.25 |      89.94 |    90.05 |
|       10000 |  185.4 ms |             53,934 |    95.70 |   163.01 |   180.19 |     181.70 |   182.00 |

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
  • Raw Worker IPC Round-Trip      : 0.0181 ms/op
  • End-to-End Runtime Task Cost    : 0.0355 ms/op
  • Scheduler + Graph Overhead     : 0.0174 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,105 |       0.37 |       0.39 |       0.39 |       0.39 |
|         100 |     0.6 ms |              165,092 |       0.29 |       0.35 |       0.39 |       0.39 |
|         500 |     1.6 ms |              315,559 |       0.71 |       1.19 |       1.22 |       1.27 |
|        1000 |     2.5 ms |              392,488 |       1.23 |       2.04 |       2.12 |       2.14 |
|        5000 |    20.4 ms |              245,465 |      13.98 |      15.39 |      15.88 |      15.93 |
|       10000 |    42.4 ms |              235,782 |      20.60 |      31.00 |      31.30 |      33.82 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.16 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 71.81 MB
  • V8/JSC Heap Used             : 13.79 MB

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
| 1 CPU + 1 IO  |       2 |   50.2 ms |            199,060 |    28.27 |    35.23 |    35.60 |    35.74 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   31.0 ms |            322,659 |    16.94 |    23.74 |    23.80 |    23.83 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   26.1 ms |            382,721 |    13.77 |    18.61 |    19.45 |    19.50 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   24.8 ms |            403,905 |    11.52 |    17.10 |    17.37 |    17.38 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 60.1 ms
  • Peak Throughput Rate       : 415,733 ops/sec
  • Latency Distribution       : p50: 25.93ms | p90: 42.65ms | p99: 43.54ms | p99.9: 43.79ms | Max: 43.84ms
  • Memory (RSS)               : Baseline: 99.5 MB | Peak: 108.3 MB | Cooldown: 66.4 MB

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
|        1000 |   10.1 ms |             99,137 |     4.21 |     5.05 |     5.47 |       5.93 |     5.93 |
|        5000 |   19.7 ms |            253,503 |     9.53 |    11.11 |    13.61 |      13.70 |    13.74 |
|       10000 |   34.4 ms |            290,830 |    16.78 |    24.22 |    24.74 |      24.88 |    24.90 |
|       25000 |   62.2 ms |            402,135 |    30.51 |    42.34 |    44.23 |      44.29 |    44.30 |
|       50000 |  105.9 ms |            472,059 |    55.53 |    73.25 |    77.56 |      77.60 |    77.61 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.6 ms |            131,314 |     3.04 |     4.05 |     4.65 |       5.05 |     5.05 |
|        5000 |   15.3 ms |            326,017 |     7.00 |    10.29 |    11.25 |      11.39 |    11.39 |
|       10000 |   42.2 ms |            237,148 |    23.62 |    32.92 |    34.85 |      35.01 |    35.02 |
|       25000 |  104.1 ms |            240,100 |    55.34 |    86.65 |    91.25 |      91.31 |    91.32 |
|       50000 |  180.2 ms |            277,503 |    98.59 |   139.61 |   147.68 |     147.91 |   147.92 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   21.9 ms |             45,627 |    11.71 |    19.22 |    20.86 |      21.02 |    21.02 |
|        5000 |   92.9 ms |             53,848 |    50.40 |    82.29 |    89.25 |      89.94 |    90.05 |
|       10000 |  185.4 ms |             53,934 |    95.70 |   163.01 |   180.19 |     181.70 |   182.00 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 125.3 MB
  • Settled Cooldown RSS   : 64.9 MB (Clean GC release)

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
| Yatta     |      80,407 |     1.00x |     5% | 1.42ms | 1.86ms | 2.36ms |
| Raw Bun   |     100,418 |     1.25x |    30% | 1.12ms | 1.45ms | 2.15ms |
| Hono      |      86,103 |     1.07x |    22% | 1.31ms | 1.83ms | 2.30ms |
| Elysia    |      95,927 |     1.19x |     6% | 1.18ms | 1.48ms | 2.24ms |
| Express   |      39,164 |     0.49x |     3% | 2.63ms | 4.29ms | 5.66ms |
| Fastify   |      53,446 |     0.66x |     6% | 2.08ms | 3.27ms | 3.74ms |
| Koa       |      40,915 |     0.51x |     9% | 2.57ms | 4.12ms | 4.88ms |

  Yatta vs Raw Bun gap (25%) is inside run-to-run spread (Yatta 5%, Raw 30%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 30%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
