# Yatta Benchmarks

> Last run: `2026-12-28T17:22:12Z` · commit [`efed99f`](https://github.com/psrockstar098/yatta.js/commit/efed99f09ccbfe38ccef89f5d978719683c74ba4) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 56.0 ms
  • End-to-End Runtime Task Cost    : 0.0224 ms/op
  • Peak RSS Memory        : 129.2 MB
  • RSS Heap Memory             : 69.84 MB
  • Raw Worker IPC Round-Trip      : 0.0102 ms/op
  • Scheduler + Graph Overhead     : 0.0122 ms/op
  • Settled Cooldown RSS   : 60.9 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.72 MB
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
| Yatta     |      89,970 |     1.00x |     6% | 1.20ms | 1.44ms | 1.89ms |
| Raw Bun   |      80,120 |     0.89x |    18% | 1.11ms | 2.62ms | 2.73ms |
| Hono      |      90,214 |     1.00x |    10% | 1.16ms | 1.71ms | 2.45ms |
| Elysia    |      87,654 |     0.97x |    13% | 1.10ms | 2.25ms | 3.03ms |
| Express   |      55,103 |     0.61x |    17% | 1.87ms | 2.85ms | 3.33ms |
| Fastify   |      69,953 |     0.78x |     5% | 1.47ms | 2.29ms | 3.12ms |
| Koa       |      57,681 |     0.64x |     8% | 1.76ms | 2.70ms | 3.29ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               15,039 |       0.29 |       0.29 |       0.29 |       0.29 |
|         100 |     0.4 ms |              247,138 |       0.11 |       0.31 |       0.34 |       0.34 |
|         500 |     1.1 ms |              434,875 |       0.45 |       1.00 |       1.03 |       1.04 |
|        1000 |     1.8 ms |              561,278 |       0.86 |       1.47 |       1.56 |       1.58 |
|        5000 |    13.4 ms |              372,705 |       7.41 |       9.07 |       9.41 |       9.45 |
|       10000 |    31.5 ms |              317,564 |      19.76 |      25.69 |      25.81 |      25.84 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.8 ms |            207,984 |     3.07 |     3.55 |     3.74 |       3.90 |     3.90 |
|        5000 |   13.7 ms |            364,988 |     7.15 |     9.59 |     9.81 |       9.83 |     9.83 |
|       10000 |   28.3 ms |            352,974 |    14.69 |    20.26 |    20.61 |      20.70 |    20.71 |
|       25000 |   52.6 ms |            475,272 |    29.55 |    39.88 |    42.45 |      42.48 |    42.48 |
|       50000 |  103.5 ms |            483,013 |    55.60 |    80.58 |    84.91 |      85.04 |    85.05 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.7 ms |            268,146 |     1.79 |     2.27 |     2.48 |       2.50 |     2.50 |
|        5000 |   12.3 ms |            406,998 |     5.98 |     8.58 |     8.93 |       8.94 |     8.94 |
|       10000 |   32.2 ms |            310,915 |    18.24 |    27.51 |    28.08 |      28.10 |    28.10 |
|       25000 |   75.8 ms |            329,870 |    37.04 |    63.59 |    67.25 |      67.40 |    67.41 |
|       50000 |  138.5 ms |            361,015 |    68.15 |   111.56 |   119.11 |     119.38 |   119.49 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   14.5 ms |             68,778 |     8.00 |    12.48 |    13.73 |      13.91 |    13.91 |
|        5000 |   58.5 ms |             85,467 |    31.06 |    50.91 |    55.60 |      56.50 |    56.57 |
|       10000 |  133.8 ms |             74,725 |    69.56 |   115.78 |   129.85 |     131.64 |   131.81 |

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
  • Raw Worker IPC Round-Trip      : 0.0102 ms/op
  • End-to-End Runtime Task Cost    : 0.0224 ms/op
  • Scheduler + Graph Overhead     : 0.0122 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               15,039 |       0.29 |       0.29 |       0.29 |       0.29 |
|         100 |     0.4 ms |              247,138 |       0.11 |       0.31 |       0.34 |       0.34 |
|         500 |     1.1 ms |              434,875 |       0.45 |       1.00 |       1.03 |       1.04 |
|        1000 |     1.8 ms |              561,278 |       0.86 |       1.47 |       1.56 |       1.58 |
|        5000 |    13.4 ms |              372,705 |       7.41 |       9.07 |       9.41 |       9.45 |
|       10000 |    31.5 ms |              317,564 |      19.76 |      25.69 |      25.81 |      25.84 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.16 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.84 MB
  • V8/JSC Heap Used             : 13.72 MB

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
| 1 CPU + 1 IO  |       2 |   39.4 ms |            253,545 |    18.87 |    26.54 |    26.65 |    26.67 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   38.0 ms |            262,999 |    21.31 |    30.43 |    30.46 |    30.48 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   20.5 ms |            488,188 |     9.08 |    14.38 |    15.06 |    15.17 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   17.4 ms |            573,493 |     9.07 |    13.39 |    13.43 |    13.43 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 56.0 ms
  • Peak Throughput Rate       : 446,414 ops/sec
  • Latency Distribution       : p50: 26.38ms | p90: 40.57ms | p99: 40.99ms | p99.9: 41.25ms | Max: 41.29ms
  • Memory (RSS)               : Baseline: 90.0 MB | Peak: 110.1 MB | Cooldown: 83.1 MB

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
|        1000 |    4.8 ms |            207,984 |     3.07 |     3.55 |     3.74 |       3.90 |     3.90 |
|        5000 |   13.7 ms |            364,988 |     7.15 |     9.59 |     9.81 |       9.83 |     9.83 |
|       10000 |   28.3 ms |            352,974 |    14.69 |    20.26 |    20.61 |      20.70 |    20.71 |
|       25000 |   52.6 ms |            475,272 |    29.55 |    39.88 |    42.45 |      42.48 |    42.48 |
|       50000 |  103.5 ms |            483,013 |    55.60 |    80.58 |    84.91 |      85.04 |    85.05 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.7 ms |            268,146 |     1.79 |     2.27 |     2.48 |       2.50 |     2.50 |
|        5000 |   12.3 ms |            406,998 |     5.98 |     8.58 |     8.93 |       8.94 |     8.94 |
|       10000 |   32.2 ms |            310,915 |    18.24 |    27.51 |    28.08 |      28.10 |    28.10 |
|       25000 |   75.8 ms |            329,870 |    37.04 |    63.59 |    67.25 |      67.40 |    67.41 |
|       50000 |  138.5 ms |            361,015 |    68.15 |   111.56 |   119.11 |     119.38 |   119.49 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   14.5 ms |             68,778 |     8.00 |    12.48 |    13.73 |      13.91 |    13.91 |
|        5000 |   58.5 ms |             85,467 |    31.06 |    50.91 |    55.60 |      56.50 |    56.57 |
|       10000 |  133.8 ms |             74,725 |    69.56 |   115.78 |   129.85 |     131.64 |   131.81 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 129.2 MB
  • Settled Cooldown RSS   : 60.9 MB (Clean GC release)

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
| Yatta     |      89,970 |     1.00x |     6% | 1.20ms | 1.44ms | 1.89ms |
| Raw Bun   |      80,120 |     0.89x |    18% | 1.11ms | 2.62ms | 2.73ms |
| Hono      |      90,214 |     1.00x |    10% | 1.16ms | 1.71ms | 2.45ms |
| Elysia    |      87,654 |     0.97x |    13% | 1.10ms | 2.25ms | 3.03ms |
| Express   |      55,103 |     0.61x |    17% | 1.87ms | 2.85ms | 3.33ms |
| Fastify   |      69,953 |     0.78x |     5% | 1.47ms | 2.29ms | 3.12ms |
| Koa       |      57,681 |     0.64x |     8% | 1.76ms | 2.70ms | 3.29ms |

  Yatta vs Raw Bun gap (11%) is inside run-to-run spread (Yatta 6%, Raw 18%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 18%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
