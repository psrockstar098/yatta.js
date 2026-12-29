# Yatta Benchmarks

> Last run: `2026-12-29T23:44:46Z` · commit [`c970b96`](https://github.com/psrockstar098/yatta.js/commit/c970b96165de24cb29b2b812a5d6c941b58143c0) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 48.1 ms
  • End-to-End Runtime Task Cost    : 0.0258 ms/op
  • Peak RSS Memory        : 84.8 MB
  • RSS Heap Memory             : 74.38 MB
  • Raw Worker IPC Round-Trip      : 0.0259 ms/op
  • Scheduler + Graph Overhead     : -0.0001 ms/op (noise floor — at/below raw IPC)
  • Settled Cooldown RSS   : 67.7 MB (Clean GC release)
  • V8/JSC Heap Used             : 5.13 MB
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
| Yatta     |      84,612 |     1.00x |    19% | 1.01ms | 2.43ms | 2.60ms |
| Yatta Native |      77,988 |     0.92x |     6% | 1.22ms | 1.80ms | 3.16ms |
| Raw Bun   |      79,551 |     0.94x |    24% | 1.10ms | 2.42ms | 2.59ms |
| Hono      |      83,666 |     0.99x |    11% | 1.07ms | 2.42ms | 2.59ms |
| Elysia    |      76,622 |     0.91x |    31% | 1.18ms | 2.52ms | 2.63ms |
| Express   |      57,575 |     0.68x |    15% | 1.52ms | 2.85ms | 3.76ms |
| Fastify   |      76,054 |     0.90x |     9% | 1.24ms | 2.21ms | 3.36ms |
| Koa       |      57,158 |     0.68x |    19% | 1.73ms | 2.73ms | 3.43ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,972 |       0.63 |       0.67 |       0.67 |       0.67 |
|         100 |     0.5 ms |              182,563 |       0.49 |       0.53 |       0.54 |       0.54 |
|         500 |     1.4 ms |              368,658 |       1.16 |       1.34 |       1.35 |       1.35 |
|        1000 |     3.5 ms |              287,713 |       3.19 |       3.45 |       3.47 |       3.47 |
|        5000 |    16.8 ms |              296,854 |      13.00 |      16.65 |      16.81 |      16.84 |
|       10000 |    23.8 ms |              420,247 |      15.07 |      23.32 |      23.72 |      23.79 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.4 ms |            225,495 |     3.96 |     4.35 |     4.42 |       4.43 |     4.43 |
|        5000 |   15.0 ms |            332,567 |    12.36 |    14.78 |    15.01 |      15.03 |    15.03 |
|       10000 |   22.2 ms |            450,339 |    15.85 |    21.68 |    22.16 |      22.20 |    22.20 |
|       25000 |   49.2 ms |            507,790 |    32.61 |    46.66 |    49.12 |      49.22 |    49.23 |
|       50000 |  102.5 ms |            488,021 |    67.93 |    96.76 |   102.19 |     102.43 |   102.45 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.4 ms |            185,042 |     3.76 |     4.35 |     5.38 |       5.40 |     5.40 |
|        5000 |   17.6 ms |            283,482 |    12.72 |    17.14 |    17.60 |      17.63 |    17.63 |
|       10000 |   33.1 ms |            302,181 |    21.64 |    32.09 |    32.95 |      33.08 |    33.09 |
|       25000 |   81.3 ms |            307,443 |    48.86 |    77.56 |    81.08 |      81.29 |    81.31 |
|       50000 |  169.9 ms |            294,335 |   100.95 |   159.00 |   168.02 |     169.60 |   169.87 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   28.2 ms |             35,440 |    14.35 |    25.87 |    28.00 |      28.21 |    28.21 |
|        5000 |  147.2 ms |             33,963 |    70.04 |   130.21 |   145.83 |     147.11 |   147.21 |
|       10000 |  298.3 ms |             33,518 |   144.59 |   261.96 |   295.19 |     297.99 |   298.33 |

## Full logs

<details>
<summary>Worker runtime deep profile (full log)</summary>

```

=======================================================
   🚀 YATTA WORKER RUNTIME — DEEP PROFILE & STRESS TEST
=======================================================

[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 3 (smol: false)
  • Total OS Threads  : 4
[1] Layer Overhead Decomposition (Micro-benchmarking 2,000 calls each):
  • Raw Worker IPC Round-Trip      : 0.0259 ms/op
  • End-to-End Runtime Task Cost    : 0.0258 ms/op
  • Scheduler + Graph Overhead     : -0.0001 ms/op (noise floor — at/below raw IPC)

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,972 |       0.63 |       0.67 |       0.67 |       0.67 |
|         100 |     0.5 ms |              182,563 |       0.49 |       0.53 |       0.54 |       0.54 |
|         500 |     1.4 ms |              368,658 |       1.16 |       1.34 |       1.35 |       1.35 |
|        1000 |     3.5 ms |              287,713 |       3.19 |       3.45 |       3.47 |       3.47 |
|        5000 |    16.8 ms |              296,854 |      13.00 |      16.65 |      16.81 |      16.84 |
|       10000 |    23.8 ms |              420,247 |      15.07 |      23.32 |      23.72 |      23.79 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 74.38 MB
  • V8/JSC Heap Used             : 5.13 MB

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

[1] Hardware Topology Matrix Sweep (10,000 tasks, 4 cores, 1 discarded warmup round + 3 rotated rounds, true median):
| Configuration | Threads | Duration  | Throughput (ops/s) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) |
|:--------------|:-------:|:---------:|:------------------:|:--------:|:--------:|:--------:|:--------:|
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  warmup 1+1: 306,716 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  warmup 1+2: 481,365 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  warmup 2+1: 583,094 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  warmup 2+2: 514,305 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 1 1+2: 569,141 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 1 2+1: 476,328 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 1 2+2: 450,898 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 1 1+1: 499,965 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 2 2+1: 589,935 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 2 2+2: 502,705 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 2 1+1: 604,250 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 2 1+2: 522,845 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 3 2+2: 575,699 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 3 1+1: 594,700 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 3 1+2: 532,115 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 3 2+1: 591,708 ops/s
| 1 CPU + 1 IO  |       2 |   16.8 ms |            594,700 |    10.74 |    16.59 |    16.77 |    16.81 |
| 1 CPU + 2 IO  |       3 |   18.8 ms |            532,115 |    10.25 |    17.84 |    18.53 |    18.79 |
| 2 CPU + 1 IO  |       3 |   17.0 ms |            589,935 |    10.34 |    16.71 |    16.88 |    16.95 |
| 2 CPU + 2 IO  |       4 |   19.9 ms |            502,705 |    11.25 |    18.53 |    19.58 |    19.89 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 3 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 48.1 ms
  • Peak Throughput Rate       : 519,990 ops/sec
  • Latency Distribution       : p50: 31.86ms | p90: 47.07ms | p99: 47.96ms | p99.9: 48.06ms | Max: 48.07ms
  • Memory (RSS)               : Baseline: 74.4 MB | Peak: 100.9 MB | Cooldown: 75.4 MB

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
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 3 (smol: false)
  • Total OS Threads  : 4
📊 [WORKLOAD 1] Zero-Delay FastPing (IPC & Scheduler Baseline):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.4 ms |            225,495 |     3.96 |     4.35 |     4.42 |       4.43 |     4.43 |
|        5000 |   15.0 ms |            332,567 |    12.36 |    14.78 |    15.01 |      15.03 |    15.03 |
|       10000 |   22.2 ms |            450,339 |    15.85 |    21.68 |    22.16 |      22.20 |    22.20 |
|       25000 |   49.2 ms |            507,790 |    32.61 |    46.66 |    49.12 |      49.22 |    49.23 |
|       50000 |  102.5 ms |            488,021 |    67.93 |    96.76 |   102.19 |     102.43 |   102.45 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.4 ms |            185,042 |     3.76 |     4.35 |     5.38 |       5.40 |     5.40 |
|        5000 |   17.6 ms |            283,482 |    12.72 |    17.14 |    17.60 |      17.63 |    17.63 |
|       10000 |   33.1 ms |            302,181 |    21.64 |    32.09 |    32.95 |      33.08 |    33.09 |
|       25000 |   81.3 ms |            307,443 |    48.86 |    77.56 |    81.08 |      81.29 |    81.31 |
|       50000 |  169.9 ms |            294,335 |   100.95 |   159.00 |   168.02 |     169.60 |   169.87 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   28.2 ms |             35,440 |    14.35 |    25.87 |    28.00 |      28.21 |    28.21 |
|        5000 |  147.2 ms |             33,963 |    70.04 |   130.21 |   145.83 |     147.11 |   147.21 |
|       10000 |  298.3 ms |             33,518 |   144.59 |   261.96 |   295.19 |     297.99 |   298.33 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 84.8 MB
  • Settled Cooldown RSS   : 67.7 MB (Clean GC release)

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
Method: one process per framework + separate client process, 5 repetitions each, median reported.
All frameworks run under Bun; Express/Fastify/Koa via Bun's Node-compat HTTP server, not Node.
Bare single-route dispatch only — no auth/db/middleware. Two Yatta lanes only: Yatta (app API) and Yatta Native (merged best lane; plain dynamic handler here, same workload as the rest).

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      84,612 |     1.00x |    19% | 1.01ms | 2.43ms | 2.60ms |
| Yatta Native |      77,988 |     0.92x |     6% | 1.22ms | 1.80ms | 3.16ms |
| Raw Bun   |      79,551 |     0.94x |    24% | 1.10ms | 2.42ms | 2.59ms |
| Hono      |      83,666 |     0.99x |    11% | 1.07ms | 2.42ms | 2.59ms |
| Elysia    |      76,622 |     0.91x |    31% | 1.18ms | 2.52ms | 2.63ms |
| Express   |      57,575 |     0.68x |    15% | 1.52ms | 2.85ms | 3.76ms |
| Fastify   |      76,054 |     0.90x |     9% | 1.24ms | 2.21ms | 3.36ms |
| Koa       |      57,158 |     0.68x |    19% | 1.73ms | 2.73ms | 3.43ms |

  Yatta vs Raw Bun gap (6%) is inside run-to-run spread (Yatta 19%, Raw 24%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 31%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
