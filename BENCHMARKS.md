# Yatta Benchmarks

> Last run: `2026-12-29T15:03:43Z` · commit [`9a5a60d`](https://github.com/psrockstar098/yatta.js/commit/9a5a60d849816566811621687e4f7ab0481dd1a6) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 45.9 ms
  • End-to-End Runtime Task Cost    : 0.0081 ms/op
  • Peak RSS Memory        : 190.1 MB
  • RSS Heap Memory             : 70.10 MB
  • Raw Worker IPC Round-Trip      : 0.0068 ms/op
  • Scheduler + Graph Overhead     : 0.0013 ms/op
  • Settled Cooldown RSS   : 58.1 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.40 MB
  • Worker Fleet Event Loop Lag : 10.08 ms (Zero event-loop freezing ⚡)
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
| Yatta     |     125,415 |     1.00x |    19% | 0.87ms | 1.23ms | 1.58ms |
| Raw Bun   |     139,166 |     1.11x |    26% | 0.78ms | 1.11ms | 1.37ms |
| Hono      |     127,543 |     1.02x |    28% | 0.87ms | 1.18ms | 1.48ms |
| Elysia    |     135,895 |     1.08x |     7% | 0.79ms | 1.14ms | 1.47ms |
| Express   |      69,475 |     0.55x |     9% | 1.55ms | 2.34ms | 2.87ms |
| Fastify   |      91,297 |     0.73x |     5% | 1.18ms | 1.82ms | 2.34ms |
| Koa       |      70,489 |     0.56x |     4% | 1.50ms | 2.30ms | 3.18ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.4 ms |               24,261 |       0.20 |       0.21 |       0.21 |       0.21 |
|         100 |     0.6 ms |              155,165 |       0.31 |       0.38 |       0.40 |       0.40 |
|         500 |     1.9 ms |              260,158 |       1.23 |       1.47 |       1.51 |       1.52 |
|        1000 |     4.3 ms |              234,069 |       2.41 |       3.60 |       3.89 |       3.97 |
|        5000 |    13.2 ms |              378,564 |       6.83 |       9.39 |       9.56 |       9.61 |
|       10000 |    21.2 ms |              470,889 |      11.36 |      15.03 |      15.27 |      15.33 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.3 ms |            158,408 |     2.57 |     4.08 |     4.98 |       5.27 |     5.27 |
|        5000 |   15.0 ms |            332,275 |     7.83 |     8.96 |     9.17 |       9.29 |     9.30 |
|       10000 |   25.2 ms |            396,823 |    13.68 |    17.35 |    18.04 |      18.17 |    18.18 |
|       25000 |   41.4 ms |            603,380 |    21.31 |    28.84 |    30.49 |      30.56 |    30.56 |
|       50000 |   69.9 ms |            715,420 |    37.64 |    47.45 |    50.01 |      50.03 |    50.04 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.5 ms |            181,681 |     2.00 |     3.21 |     3.23 |       3.23 |     3.23 |
|        5000 |   14.3 ms |            348,515 |     7.19 |    10.63 |    10.97 |      10.98 |    10.98 |
|       10000 |   29.7 ms |            337,077 |    16.64 |    23.48 |    24.01 |      24.21 |    24.23 |
|       25000 |   65.7 ms |            380,577 |    35.38 |    52.87 |    55.76 |      56.19 |    56.24 |
|       50000 |  112.9 ms |            443,054 |    52.52 |    83.44 |    91.76 |      92.09 |    92.12 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.7 ms |            102,596 |     5.67 |     8.49 |     9.02 |       9.11 |     9.11 |
|        5000 |   40.9 ms |            122,180 |    21.42 |    36.30 |    39.10 |      39.72 |    39.76 |
|       10000 |   80.4 ms |            124,399 |    37.09 |    66.10 |    76.85 |      77.61 |    77.72 |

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
  • Raw Worker IPC Round-Trip      : 0.0068 ms/op
  • End-to-End Runtime Task Cost    : 0.0081 ms/op
  • Scheduler + Graph Overhead     : 0.0013 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.4 ms |               24,261 |       0.20 |       0.21 |       0.21 |       0.21 |
|         100 |     0.6 ms |              155,165 |       0.31 |       0.38 |       0.40 |       0.40 |
|         500 |     1.9 ms |              260,158 |       1.23 |       1.47 |       1.51 |       1.52 |
|        1000 |     4.3 ms |              234,069 |       2.41 |       3.60 |       3.89 |       3.97 |
|        5000 |    13.2 ms |              378,564 |       6.83 |       9.39 |       9.56 |       9.61 |
|       10000 |    21.2 ms |              470,889 |      11.36 |      15.03 |      15.27 |      15.33 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.08 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 70.10 MB
  • V8/JSC Heap Used             : 13.40 MB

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
| 1 CPU + 1 IO  |       2 |   31.9 ms |            313,669 |    16.63 |    22.38 |    23.71 |    23.74 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   26.7 ms |            374,957 |    12.88 |    18.44 |    18.46 |    18.47 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   20.9 ms |            479,471 |    11.39 |    14.89 |    15.67 |    15.69 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   16.6 ms |            603,482 |     7.08 |    11.85 |    12.39 |    12.53 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 45.9 ms
  • Peak Throughput Rate       : 544,572 ops/sec
  • Latency Distribution       : p50: 22.61ms | p90: 33.73ms | p99: 34.18ms | p99.9: 34.22ms | Max: 34.23ms
  • Memory (RSS)               : Baseline: 93.1 MB | Peak: 111.4 MB | Cooldown: 84.0 MB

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
|        1000 |    6.3 ms |            158,408 |     2.57 |     4.08 |     4.98 |       5.27 |     5.27 |
|        5000 |   15.0 ms |            332,275 |     7.83 |     8.96 |     9.17 |       9.29 |     9.30 |
|       10000 |   25.2 ms |            396,823 |    13.68 |    17.35 |    18.04 |      18.17 |    18.18 |
|       25000 |   41.4 ms |            603,380 |    21.31 |    28.84 |    30.49 |      30.56 |    30.56 |
|       50000 |   69.9 ms |            715,420 |    37.64 |    47.45 |    50.01 |      50.03 |    50.04 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.5 ms |            181,681 |     2.00 |     3.21 |     3.23 |       3.23 |     3.23 |
|        5000 |   14.3 ms |            348,515 |     7.19 |    10.63 |    10.97 |      10.98 |    10.98 |
|       10000 |   29.7 ms |            337,077 |    16.64 |    23.48 |    24.01 |      24.21 |    24.23 |
|       25000 |   65.7 ms |            380,577 |    35.38 |    52.87 |    55.76 |      56.19 |    56.24 |
|       50000 |  112.9 ms |            443,054 |    52.52 |    83.44 |    91.76 |      92.09 |    92.12 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.7 ms |            102,596 |     5.67 |     8.49 |     9.02 |       9.11 |     9.11 |
|        5000 |   40.9 ms |            122,180 |    21.42 |    36.30 |    39.10 |      39.72 |    39.76 |
|       10000 |   80.4 ms |            124,399 |    37.09 |    66.10 |    76.85 |      77.61 |    77.72 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 190.1 MB
  • Settled Cooldown RSS   : 58.1 MB (Clean GC release)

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
| Yatta     |     125,415 |     1.00x |    19% | 0.87ms | 1.23ms | 1.58ms |
| Raw Bun   |     139,166 |     1.11x |    26% | 0.78ms | 1.11ms | 1.37ms |
| Hono      |     127,543 |     1.02x |    28% | 0.87ms | 1.18ms | 1.48ms |
| Elysia    |     135,895 |     1.08x |     7% | 0.79ms | 1.14ms | 1.47ms |
| Express   |      69,475 |     0.55x |     9% | 1.55ms | 2.34ms | 2.87ms |
| Fastify   |      91,297 |     0.73x |     5% | 1.18ms | 1.82ms | 2.34ms |
| Koa       |      70,489 |     0.56x |     4% | 1.50ms | 2.30ms | 3.18ms |

  Yatta vs Raw Bun gap (11%) is inside run-to-run spread (Yatta 19%, Raw 26%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 28%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
