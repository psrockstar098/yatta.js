# Yatta Benchmarks

> Last run: `2026-12-28T03:50:21Z` · commit [`d8b0d17`](https://github.com/psrockstar098/yatta.js/commit/d8b0d17adf103fca7be8d7260f78a9f119855ef8) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 75.2 ms
  • End-to-End Runtime Task Cost    : 0.0256 ms/op
  • Peak RSS Memory        : 149.3 MB
  • RSS Heap Memory             : 69.84 MB
  • Raw Worker IPC Round-Trip      : 0.0204 ms/op
  • Scheduler + Graph Overhead     : 0.0052 ms/op
  • Settled Cooldown RSS   : 58.8 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.59 MB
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
| Yatta     |      62,901 |     1.00x |    32% | 1.65ms | 2.41ms | 3.74ms |
| Raw Bun   |      48,919 |     0.78x |     8% | 1.76ms | 3.59ms | 3.75ms |
| Hono      |      66,687 |     1.06x |    12% | 1.59ms | 2.22ms | 3.50ms |
| Elysia    |      53,806 |     0.86x |    25% | 1.64ms | 3.48ms | 3.70ms |
| Express   |      44,888 |     0.71x |    17% | 2.32ms | 3.41ms | 4.44ms |
| Fastify   |      53,392 |     0.85x |    15% | 1.95ms | 3.03ms | 3.82ms |
| Koa       |      44,348 |     0.71x |     7% | 2.33ms | 3.49ms | 5.02ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               15,004 |       0.30 |       0.32 |       0.32 |       0.32 |
|         100 |     0.5 ms |              207,759 |       0.23 |       0.34 |       0.35 |       0.35 |
|         500 |     2.1 ms |              239,171 |       0.73 |       1.40 |       1.43 |       1.43 |
|        1000 |     2.7 ms |              373,169 |       1.36 |       2.22 |       2.35 |       2.38 |
|        5000 |    15.8 ms |              316,812 |       9.17 |      11.12 |      11.35 |      11.40 |
|       10000 |    30.5 ms |              328,219 |      14.88 |      22.47 |      22.89 |      22.91 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.6 ms |            103,907 |     5.70 |     6.85 |     8.24 |       8.64 |     8.64 |
|        5000 |   16.2 ms |            308,963 |     8.06 |     8.90 |     9.43 |       9.49 |     9.50 |
|       10000 |   32.7 ms |            306,045 |    14.60 |    23.91 |    24.57 |      24.61 |    24.61 |
|       25000 |   58.8 ms |            425,235 |    27.40 |    37.81 |    40.05 |      40.07 |    40.08 |
|       50000 |  137.2 ms |            364,385 |    65.93 |   106.14 |   113.96 |     114.35 |   114.41 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.1 ms |            165,220 |     2.79 |     3.89 |     4.14 |       4.41 |     4.41 |
|        5000 |   17.5 ms |            286,179 |     8.07 |    12.39 |    12.85 |      12.86 |    12.86 |
|       10000 |   38.0 ms |            263,093 |    18.93 |    31.51 |    32.32 |      32.35 |    32.36 |
|       25000 |  114.4 ms |            218,470 |    55.04 |    93.68 |    99.26 |      99.36 |    99.36 |
|       50000 |  206.3 ms |            242,332 |   108.40 |   167.98 |   177.24 |     177.62 |   177.63 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   20.7 ms |             48,312 |    11.97 |    18.22 |    19.58 |      19.81 |    19.81 |
|        5000 |   69.6 ms |             71,820 |    37.65 |    58.99 |    65.98 |      66.97 |    67.06 |
|       10000 |  146.0 ms |             68,516 |    69.00 |   122.88 |   139.80 |     141.27 |   141.49 |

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
  • Raw Worker IPC Round-Trip      : 0.0204 ms/op
  • End-to-End Runtime Task Cost    : 0.0256 ms/op
  • Scheduler + Graph Overhead     : 0.0052 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               15,004 |       0.30 |       0.32 |       0.32 |       0.32 |
|         100 |     0.5 ms |              207,759 |       0.23 |       0.34 |       0.35 |       0.35 |
|         500 |     2.1 ms |              239,171 |       0.73 |       1.40 |       1.43 |       1.43 |
|        1000 |     2.7 ms |              373,169 |       1.36 |       2.22 |       2.35 |       2.38 |
|        5000 |    15.8 ms |              316,812 |       9.17 |      11.12 |      11.35 |      11.40 |
|       10000 |    30.5 ms |              328,219 |      14.88 |      22.47 |      22.89 |      22.91 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.84 MB
  • V8/JSC Heap Used             : 13.59 MB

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
| 1 CPU + 1 IO  |       2 |   43.8 ms |            228,398 |    20.08 |    32.14 |    32.77 |    33.41 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   27.2 ms |            368,181 |    16.15 |    20.78 |    21.27 |    21.32 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   33.1 ms |            301,819 |    15.75 |    26.65 |    26.91 |    27.10 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   24.1 ms |            415,251 |    11.94 |    17.98 |    18.41 |    18.43 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 75.2 ms
  • Peak Throughput Rate       : 332,664 ops/sec
  • Latency Distribution       : p50: 37.17ms | p90: 57.72ms | p99: 58.63ms | p99.9: 58.69ms | Max: 58.72ms
  • Memory (RSS)               : Baseline: 93.8 MB | Peak: 110.5 MB | Cooldown: 83.2 MB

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
|        1000 |    9.6 ms |            103,907 |     5.70 |     6.85 |     8.24 |       8.64 |     8.64 |
|        5000 |   16.2 ms |            308,963 |     8.06 |     8.90 |     9.43 |       9.49 |     9.50 |
|       10000 |   32.7 ms |            306,045 |    14.60 |    23.91 |    24.57 |      24.61 |    24.61 |
|       25000 |   58.8 ms |            425,235 |    27.40 |    37.81 |    40.05 |      40.07 |    40.08 |
|       50000 |  137.2 ms |            364,385 |    65.93 |   106.14 |   113.96 |     114.35 |   114.41 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.1 ms |            165,220 |     2.79 |     3.89 |     4.14 |       4.41 |     4.41 |
|        5000 |   17.5 ms |            286,179 |     8.07 |    12.39 |    12.85 |      12.86 |    12.86 |
|       10000 |   38.0 ms |            263,093 |    18.93 |    31.51 |    32.32 |      32.35 |    32.36 |
|       25000 |  114.4 ms |            218,470 |    55.04 |    93.68 |    99.26 |      99.36 |    99.36 |
|       50000 |  206.3 ms |            242,332 |   108.40 |   167.98 |   177.24 |     177.62 |   177.63 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   20.7 ms |             48,312 |    11.97 |    18.22 |    19.58 |      19.81 |    19.81 |
|        5000 |   69.6 ms |             71,820 |    37.65 |    58.99 |    65.98 |      66.97 |    67.06 |
|       10000 |  146.0 ms |             68,516 |    69.00 |   122.88 |   139.80 |     141.27 |   141.49 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 149.3 MB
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
| Yatta     |      62,901 |     1.00x |    32% | 1.65ms | 2.41ms | 3.74ms |
| Raw Bun   |      48,919 |     0.78x |     8% | 1.76ms | 3.59ms | 3.75ms |
| Hono      |      66,687 |     1.06x |    12% | 1.59ms | 2.22ms | 3.50ms |
| Elysia    |      53,806 |     0.86x |    25% | 1.64ms | 3.48ms | 3.70ms |
| Express   |      44,888 |     0.71x |    17% | 2.32ms | 3.41ms | 4.44ms |
| Fastify   |      53,392 |     0.85x |    15% | 1.95ms | 3.03ms | 3.82ms |
| Koa       |      44,348 |     0.71x |     7% | 2.33ms | 3.49ms | 5.02ms |

  Yatta vs Raw Bun gap (22%) is inside run-to-run spread (Yatta 32%, Raw 8%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 32%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
