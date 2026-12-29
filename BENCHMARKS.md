# Yatta Benchmarks

> Last run: `2026-12-29T22:05:13Z` · commit [`7fc9f86`](https://github.com/psrockstar098/yatta.js/commit/7fc9f862a20cfa5a45c0ed6f349f64eb116f8752) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 42.3 ms
  • End-to-End Runtime Task Cost    : 0.0157 ms/op
  • Peak RSS Memory        : 86.0 MB
  • RSS Heap Memory             : 74.21 MB
  • Raw Worker IPC Round-Trip      : 0.0165 ms/op
  • Scheduler + Graph Overhead     : -0.0008 ms/op (noise floor — at/below raw IPC)
  • Settled Cooldown RSS   : 68.8 MB (Clean GC release)
  • V8/JSC Heap Used             : 4.64 MB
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
| Yatta     |      58,614 |     1.00x |    99% | 1.45ms | 2.98ms | 3.21ms |
| Yatta Native |      82,372 |     1.41x |     9% | 1.21ms | 1.39ms | 1.70ms |
| Yatta Native Fast |      58,025 |     0.99x |     9% | 1.51ms | 2.91ms | 2.94ms |
| Yatta Native Auto |      58,787 |     1.00x |     9% | 1.48ms | 3.00ms | 3.07ms |
| Raw Bun   |      59,630 |     1.02x |     7% | 1.41ms | 2.87ms | 2.94ms |
| Hono      |      59,854 |     1.02x |     5% | 1.41ms | 2.89ms | 2.99ms |
| Elysia    |      58,556 |     1.00x |     6% | 1.45ms | 3.00ms | 3.19ms |
| Express   |      69,771 |     1.19x |    11% | 1.39ms | 2.14ms | 3.08ms |
| Fastify   |      81,261 |     1.39x |    15% | 1.09ms | 2.21ms | 2.87ms |
| Koa       |      76,393 |     1.30x |    13% | 1.29ms | 2.09ms | 3.20ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               16,928 |       0.57 |       0.59 |       0.59 |       0.59 |
|         100 |     0.3 ms |              290,847 |       0.26 |       0.32 |       0.34 |       0.34 |
|         500 |     1.2 ms |              416,923 |       0.85 |       1.19 |       1.20 |       1.20 |
|        1000 |     1.7 ms |              578,710 |       1.56 |       1.71 |       1.72 |       1.73 |
|        5000 |    10.7 ms |              465,812 |       8.35 |      10.41 |      10.70 |      10.73 |
|       10000 |    13.8 ms |              726,768 |       9.37 |      13.62 |      13.73 |      13.76 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    2.1 ms |            480,105 |     1.34 |     2.03 |     2.08 |       2.08 |     2.08 |
|        5000 |    9.8 ms |            508,864 |     7.23 |     8.72 |     9.74 |       9.80 |     9.82 |
|       10000 |   18.9 ms |            530,477 |    10.52 |    17.61 |    18.82 |      18.84 |    18.85 |
|       25000 |   44.9 ms |            556,879 |    25.35 |    42.44 |    44.80 |      44.88 |    44.89 |
|       50000 |  100.6 ms |            497,025 |    62.46 |    95.26 |   100.45 |     100.58 |   100.59 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    2.4 ms |            413,433 |     2.13 |     2.36 |     2.41 |       2.42 |     2.42 |
|        5000 |    9.9 ms |            507,014 |     6.56 |     9.52 |     9.84 |       9.86 |     9.86 |
|       10000 |   21.2 ms |            471,725 |    13.96 |    20.55 |    21.13 |      21.19 |    21.20 |
|       25000 |   64.8 ms |            385,897 |    35.73 |    61.38 |    64.62 |      64.76 |    64.78 |
|       50000 |  148.4 ms |            336,887 |    78.05 |   137.83 |   147.06 |     148.22 |   148.41 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   22.5 ms |             44,391 |    11.37 |    20.55 |    22.34 |      22.52 |    22.52 |
|        5000 |  101.6 ms |             49,216 |    50.57 |    91.65 |   100.60 |     101.51 |   101.58 |
|       10000 |  214.5 ms |             46,616 |   109.36 |   192.72 |   212.48 |     214.31 |   214.48 |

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
  • Raw Worker IPC Round-Trip      : 0.0165 ms/op
  • End-to-End Runtime Task Cost    : 0.0157 ms/op
  • Scheduler + Graph Overhead     : -0.0008 ms/op (noise floor — at/below raw IPC)

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               16,928 |       0.57 |       0.59 |       0.59 |       0.59 |
|         100 |     0.3 ms |              290,847 |       0.26 |       0.32 |       0.34 |       0.34 |
|         500 |     1.2 ms |              416,923 |       0.85 |       1.19 |       1.20 |       1.20 |
|        1000 |     1.7 ms |              578,710 |       1.56 |       1.71 |       1.72 |       1.73 |
|        5000 |    10.7 ms |              465,812 |       8.35 |      10.41 |      10.70 |      10.73 |
|       10000 |    13.8 ms |              726,768 |       9.37 |      13.62 |      13.73 |      13.76 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 74.21 MB
  • V8/JSC Heap Used             : 4.64 MB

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
  warmup 1+1: 580,448 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  warmup 1+2: 657,834 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  warmup 2+1: 821,389 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  warmup 2+2: 808,393 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 1 1+2: 823,971 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 1 2+1: 733,946 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 1 2+2: 867,664 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 1 1+1: 771,755 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 2 2+1: 889,608 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 2 2+2: 803,617 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 2 1+1: 845,038 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 2 1+2: 792,407 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 3 2+2: 871,100 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 3 1+1: 962,572 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 3 1+2: 751,244 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 3 2+1: 926,587 ops/s
| 1 CPU + 1 IO  |       2 |   11.8 ms |            845,038 |     7.15 |    11.70 |    11.80 |    11.83 |
| 1 CPU + 2 IO  |       3 |   12.6 ms |            792,407 |     5.91 |    11.78 |    12.45 |    12.62 |
| 2 CPU + 1 IO  |       3 |   11.2 ms |            889,608 |     6.48 |    11.10 |    11.21 |    11.24 |
| 2 CPU + 2 IO  |       4 |   11.5 ms |            867,664 |     6.17 |    11.29 |    11.48 |    11.52 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 3 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 42.3 ms
  • Peak Throughput Rate       : 591,335 ops/sec
  • Latency Distribution       : p50: 25.55ms | p90: 41.23ms | p99: 42.19ms | p99.9: 42.26ms | Max: 42.27ms
  • Memory (RSS)               : Baseline: 74.4 MB | Peak: 100.2 MB | Cooldown: 80.3 MB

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
|        1000 |    2.1 ms |            480,105 |     1.34 |     2.03 |     2.08 |       2.08 |     2.08 |
|        5000 |    9.8 ms |            508,864 |     7.23 |     8.72 |     9.74 |       9.80 |     9.82 |
|       10000 |   18.9 ms |            530,477 |    10.52 |    17.61 |    18.82 |      18.84 |    18.85 |
|       25000 |   44.9 ms |            556,879 |    25.35 |    42.44 |    44.80 |      44.88 |    44.89 |
|       50000 |  100.6 ms |            497,025 |    62.46 |    95.26 |   100.45 |     100.58 |   100.59 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    2.4 ms |            413,433 |     2.13 |     2.36 |     2.41 |       2.42 |     2.42 |
|        5000 |    9.9 ms |            507,014 |     6.56 |     9.52 |     9.84 |       9.86 |     9.86 |
|       10000 |   21.2 ms |            471,725 |    13.96 |    20.55 |    21.13 |      21.19 |    21.20 |
|       25000 |   64.8 ms |            385,897 |    35.73 |    61.38 |    64.62 |      64.76 |    64.78 |
|       50000 |  148.4 ms |            336,887 |    78.05 |   137.83 |   147.06 |     148.22 |   148.41 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   22.5 ms |             44,391 |    11.37 |    20.55 |    22.34 |      22.52 |    22.52 |
|        5000 |  101.6 ms |             49,216 |    50.57 |    91.65 |   100.60 |     101.51 |   101.58 |
|       10000 |  214.5 ms |             46,616 |   109.36 |   192.72 |   212.48 |     214.31 |   214.48 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 86.0 MB
  • Settled Cooldown RSS   : 68.8 MB (Clean GC release)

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
Bare single-route dispatch only — no auth/db/middleware. Client shares the runner.

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      58,614 |     1.00x |    99% | 1.45ms | 2.98ms | 3.21ms |
| Yatta Native |      82,372 |     1.41x |     9% | 1.21ms | 1.39ms | 1.70ms |
| Yatta Native Fast |      58,025 |     0.99x |     9% | 1.51ms | 2.91ms | 2.94ms |
| Yatta Native Auto |      58,787 |     1.00x |     9% | 1.48ms | 3.00ms | 3.07ms |
| Raw Bun   |      59,630 |     1.02x |     7% | 1.41ms | 2.87ms | 2.94ms |
| Hono      |      59,854 |     1.02x |     5% | 1.41ms | 2.89ms | 2.99ms |
| Elysia    |      58,556 |     1.00x |     6% | 1.45ms | 3.00ms | 3.19ms |
| Express   |      69,771 |     1.19x |    11% | 1.39ms | 2.14ms | 3.08ms |
| Fastify   |      81,261 |     1.39x |    15% | 1.09ms | 2.21ms | 2.87ms |
| Koa       |      76,393 |     1.30x |    13% | 1.29ms | 2.09ms | 3.20ms |

  Yatta vs Raw Bun gap (2%) is inside run-to-run spread (Yatta 99%, Raw 7%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 99%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
