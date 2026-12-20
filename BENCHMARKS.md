# Yatta Benchmarks

> Last run: `2026-12-20T11:20:58Z` · commit [`dffe97f`](https://github.com/psrockstar098/yatta.js/commit/dffe97f5b136cf2a20b607341a75330e8bce873e) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 41.8 ms
  • End-to-End Runtime Task Cost    : 0.0221 ms/op
  • Peak RSS Memory        : 184.9 MB
  • RSS Heap Memory             : 71.45 MB
  • Raw Worker IPC Round-Trip      : 0.0202 ms/op
  • Scheduler + Graph Overhead     : 0.0019 ms/op
  • Settled Cooldown RSS   : 111.1 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.50 MB
  • Worker Fleet Event Loop Lag : 10.09 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      86,520 |     1.00x |    37% | 1.10ms | 2.03ms | 2.63ms |
| Raw Bun   |      68,313 |     0.79x |    20% | 1.29ms | 2.65ms | 2.77ms |
| Hono      |      87,212 |     1.01x |    10% | 1.08ms | 2.08ms | 2.63ms |
| Elysia    |      72,989 |     0.84x |    10% | 1.26ms | 2.68ms | 2.73ms |
| Express   |      68,820 |     0.80x |     8% | 1.46ms | 2.18ms | 2.86ms |
| Fastify   |      82,306 |     0.95x |     6% | 1.25ms | 1.87ms | 2.49ms |
| Koa       |      70,911 |     0.82x |     4% | 1.42ms | 2.13ms | 2.65ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               15,856 |       0.28 |       0.30 |       0.30 |       0.30 |
|         100 |     0.6 ms |              180,958 |       0.19 |       0.36 |       0.36 |       0.36 |
|         500 |     1.0 ms |              493,485 |       0.50 |       0.83 |       0.86 |       0.89 |
|        1000 |     1.8 ms |              545,172 |       0.82 |       1.39 |       1.43 |       1.45 |
|        5000 |    10.1 ms |              497,062 |       5.75 |       6.72 |       7.00 |       7.01 |
|       10000 |    17.9 ms |              559,920 |       9.21 |      12.24 |      12.87 |      12.89 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.2 ms |            193,832 |     2.47 |     3.77 |     4.35 |       4.42 |     4.42 |
|        5000 |   13.0 ms |            384,091 |     6.54 |     7.47 |     8.24 |       8.28 |     8.28 |
|       10000 |   24.1 ms |            415,619 |    12.25 |    19.25 |    19.45 |      19.47 |    19.47 |
|       25000 |   45.0 ms |            555,792 |    21.91 |    31.88 |    33.67 |      33.75 |    33.76 |
|       50000 |   87.3 ms |            573,013 |    40.47 |    69.45 |    70.98 |      71.13 |    71.14 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.7 ms |            273,159 |     1.62 |     2.39 |     2.78 |       3.06 |     3.06 |
|        5000 |   14.3 ms |            349,335 |     6.92 |     9.90 |    10.24 |      10.27 |    10.27 |
|       10000 |   28.8 ms |            347,219 |    15.14 |    22.63 |    23.69 |      23.69 |    23.70 |
|       25000 |   63.9 ms |            391,374 |    31.63 |    52.38 |    55.73 |      55.77 |    55.78 |
|       50000 |  137.6 ms |            363,380 |    62.98 |   110.29 |   118.93 |     119.01 |   119.01 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   14.8 ms |             67,756 |     7.58 |    12.92 |    14.00 |      14.20 |    14.20 |
|        5000 |   58.7 ms |             85,181 |    30.28 |    51.40 |    56.57 |      57.20 |    57.27 |
|       10000 |  121.0 ms |             82,670 |    59.62 |   104.52 |   116.86 |     118.76 |   118.94 |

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
  • Raw Worker IPC Round-Trip      : 0.0202 ms/op
  • End-to-End Runtime Task Cost    : 0.0221 ms/op
  • Scheduler + Graph Overhead     : 0.0019 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               15,856 |       0.28 |       0.30 |       0.30 |       0.30 |
|         100 |     0.6 ms |              180,958 |       0.19 |       0.36 |       0.36 |       0.36 |
|         500 |     1.0 ms |              493,485 |       0.50 |       0.83 |       0.86 |       0.89 |
|        1000 |     1.8 ms |              545,172 |       0.82 |       1.39 |       1.43 |       1.45 |
|        5000 |    10.1 ms |              497,062 |       5.75 |       6.72 |       7.00 |       7.01 |
|       10000 |    17.9 ms |              559,920 |       9.21 |      12.24 |      12.87 |      12.89 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.09 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 71.45 MB
  • V8/JSC Heap Used             : 13.50 MB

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
| 1 CPU + 1 IO  |       2 |   31.2 ms |            320,363 |    14.78 |    23.39 |    24.09 |    24.22 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   22.6 ms |            441,587 |    10.31 |    16.32 |    16.34 |    16.35 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   16.7 ms |            598,595 |     7.81 |    12.25 |    12.33 |    12.35 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   17.8 ms |            563,192 |     7.84 |    12.54 |    12.62 |    12.63 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 41.8 ms
  • Peak Throughput Rate       : 597,418 ops/sec
  • Latency Distribution       : p50: 19.89ms | p90: 32.89ms | p99: 33.26ms | p99.9: 33.33ms | Max: 33.34ms
  • Memory (RSS)               : Baseline: 96.7 MB | Peak: 113.2 MB | Cooldown: 74.8 MB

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
|        1000 |    5.2 ms |            193,832 |     2.47 |     3.77 |     4.35 |       4.42 |     4.42 |
|        5000 |   13.0 ms |            384,091 |     6.54 |     7.47 |     8.24 |       8.28 |     8.28 |
|       10000 |   24.1 ms |            415,619 |    12.25 |    19.25 |    19.45 |      19.47 |    19.47 |
|       25000 |   45.0 ms |            555,792 |    21.91 |    31.88 |    33.67 |      33.75 |    33.76 |
|       50000 |   87.3 ms |            573,013 |    40.47 |    69.45 |    70.98 |      71.13 |    71.14 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.7 ms |            273,159 |     1.62 |     2.39 |     2.78 |       3.06 |     3.06 |
|        5000 |   14.3 ms |            349,335 |     6.92 |     9.90 |    10.24 |      10.27 |    10.27 |
|       10000 |   28.8 ms |            347,219 |    15.14 |    22.63 |    23.69 |      23.69 |    23.70 |
|       25000 |   63.9 ms |            391,374 |    31.63 |    52.38 |    55.73 |      55.77 |    55.78 |
|       50000 |  137.6 ms |            363,380 |    62.98 |   110.29 |   118.93 |     119.01 |   119.01 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   14.8 ms |             67,756 |     7.58 |    12.92 |    14.00 |      14.20 |    14.20 |
|        5000 |   58.7 ms |             85,181 |    30.28 |    51.40 |    56.57 |      57.20 |    57.27 |
|       10000 |  121.0 ms |             82,670 |    59.62 |   104.52 |   116.86 |     118.76 |   118.94 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 184.9 MB
  • Settled Cooldown RSS   : 111.1 MB (Clean GC release)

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
| Yatta     |      86,520 |     1.00x |    37% | 1.10ms | 2.03ms | 2.63ms |
| Raw Bun   |      68,313 |     0.79x |    20% | 1.29ms | 2.65ms | 2.77ms |
| Hono      |      87,212 |     1.01x |    10% | 1.08ms | 2.08ms | 2.63ms |
| Elysia    |      72,989 |     0.84x |    10% | 1.26ms | 2.68ms | 2.73ms |
| Express   |      68,820 |     0.80x |     8% | 1.46ms | 2.18ms | 2.86ms |
| Fastify   |      82,306 |     0.95x |     6% | 1.25ms | 1.87ms | 2.49ms |
| Koa       |      70,911 |     0.82x |     4% | 1.42ms | 2.13ms | 2.65ms |

  Yatta vs Raw Bun gap (21%) is inside run-to-run spread (Yatta 37%, Raw 20%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 37%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
