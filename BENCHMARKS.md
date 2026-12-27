# Yatta Benchmarks

> Last run: `2026-12-27T12:19:40Z` · commit [`c85caba`](https://github.com/psrockstar098/yatta.js/commit/c85caba2120559f81394db01edb6ca82b38f2d74) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 85.6 ms
  • End-to-End Runtime Task Cost    : 0.0357 ms/op
  • Peak RSS Memory        : 150.3 MB
  • RSS Heap Memory             : 65.16 MB
  • Raw Worker IPC Round-Trip      : 0.0221 ms/op
  • Scheduler + Graph Overhead     : 0.0136 ms/op
  • Settled Cooldown RSS   : 72.4 MB (Clean GC release)
  • V8/JSC Heap Used             : 8.89 MB
  • Worker Fleet Event Loop Lag : 10.20 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      54,212 |     1.00x |     5% | 2.04ms | 2.57ms | 3.21ms |
| Raw Bun   |      68,640 |     1.27x |     4% | 1.61ms | 1.87ms | 2.66ms |
| Hono      |      57,217 |     1.06x |     8% | 1.88ms | 2.61ms | 3.52ms |
| Elysia    |      64,633 |     1.19x |     5% | 1.66ms | 2.34ms | 3.29ms |
| Express   |      26,919 |     0.50x |    14% | 3.73ms | 6.77ms | 7.81ms |
| Fastify   |      38,870 |     0.72x |    27% | 2.62ms | 4.96ms | 5.94ms |
| Koa       |      26,783 |     0.49x |    11% | 3.70ms | 6.88ms | 8.14ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,566 |       0.38 |       0.40 |       0.40 |       0.40 |
|         100 |     0.6 ms |              158,761 |       0.25 |       0.43 |       0.46 |       0.46 |
|         500 |     2.0 ms |              253,365 |       0.95 |       1.56 |       1.71 |       1.75 |
|        1000 |     3.5 ms |              289,656 |       1.58 |       1.94 |       2.00 |       2.00 |
|        5000 |    22.2 ms |              225,666 |      11.81 |      15.41 |      15.46 |      15.46 |
|       10000 |    47.8 ms |              209,018 |      25.82 |      36.87 |      38.06 |      39.35 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.4 ms |            106,773 |     4.06 |     5.89 |     7.53 |       7.69 |     7.69 |
|        5000 |   29.7 ms |            168,480 |    15.96 |    19.22 |    19.40 |      19.43 |    19.43 |
|       10000 |   42.6 ms |            234,597 |    21.05 |    29.85 |    31.27 |      31.38 |    31.42 |
|       25000 |   96.4 ms |            259,368 |    45.49 |    68.36 |    72.98 |      73.15 |    73.15 |
|       50000 |  165.4 ms |            302,361 |    82.81 |   114.59 |   124.71 |     125.04 |   125.04 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.8 ms |            128,140 |     3.27 |     5.03 |     6.10 |       6.22 |     6.22 |
|        5000 |   30.4 ms |            164,541 |    13.57 |    23.31 |    23.61 |      24.06 |    24.06 |
|       10000 |   49.7 ms |            201,040 |    25.90 |    38.11 |    40.26 |      40.27 |    40.28 |
|       25000 |  138.5 ms |            180,518 |    75.48 |   105.04 |   116.30 |     116.94 |   117.00 |
|       50000 |  245.2 ms |            203,944 |   133.76 |   198.22 |   205.89 |     206.25 |   206.27 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   23.9 ms |             41,823 |    13.03 |    20.66 |    22.35 |      22.73 |    22.73 |
|        5000 |   94.4 ms |             52,988 |    46.56 |    83.05 |    90.77 |      91.55 |    91.69 |
|       10000 |  208.5 ms |             47,953 |    99.57 |   180.62 |   201.43 |     203.89 |   204.15 |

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
  • Raw Worker IPC Round-Trip      : 0.0221 ms/op
  • End-to-End Runtime Task Cost    : 0.0357 ms/op
  • Scheduler + Graph Overhead     : 0.0136 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,566 |       0.38 |       0.40 |       0.40 |       0.40 |
|         100 |     0.6 ms |              158,761 |       0.25 |       0.43 |       0.46 |       0.46 |
|         500 |     2.0 ms |              253,365 |       0.95 |       1.56 |       1.71 |       1.75 |
|        1000 |     3.5 ms |              289,656 |       1.58 |       1.94 |       2.00 |       2.00 |
|        5000 |    22.2 ms |              225,666 |      11.81 |      15.41 |      15.46 |      15.46 |
|       10000 |    47.8 ms |              209,018 |      25.82 |      36.87 |      38.06 |      39.35 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.20 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 65.16 MB
  • V8/JSC Heap Used             : 8.89 MB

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
| 1 CPU + 1 IO  |       2 |   56.3 ms |            177,575 |    27.02 |    40.40 |    40.50 |    40.54 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   36.1 ms |            276,702 |    18.93 |    26.27 |    26.32 |    26.34 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   41.2 ms |            242,817 |    19.74 |    32.59 |    33.86 |    34.24 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   33.2 ms |            300,855 |    16.45 |    24.99 |    25.00 |    25.00 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 85.6 ms
  • Peak Throughput Rate       : 292,140 ops/sec
  • Latency Distribution       : p50: 46.34ms | p90: 68.57ms | p99: 69.28ms | p99.9: 69.76ms | Max: 69.77ms
  • Memory (RSS)               : Baseline: 96.8 MB | Peak: 110.1 MB | Cooldown: 82.6 MB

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
|        1000 |    9.4 ms |            106,773 |     4.06 |     5.89 |     7.53 |       7.69 |     7.69 |
|        5000 |   29.7 ms |            168,480 |    15.96 |    19.22 |    19.40 |      19.43 |    19.43 |
|       10000 |   42.6 ms |            234,597 |    21.05 |    29.85 |    31.27 |      31.38 |    31.42 |
|       25000 |   96.4 ms |            259,368 |    45.49 |    68.36 |    72.98 |      73.15 |    73.15 |
|       50000 |  165.4 ms |            302,361 |    82.81 |   114.59 |   124.71 |     125.04 |   125.04 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.8 ms |            128,140 |     3.27 |     5.03 |     6.10 |       6.22 |     6.22 |
|        5000 |   30.4 ms |            164,541 |    13.57 |    23.31 |    23.61 |      24.06 |    24.06 |
|       10000 |   49.7 ms |            201,040 |    25.90 |    38.11 |    40.26 |      40.27 |    40.28 |
|       25000 |  138.5 ms |            180,518 |    75.48 |   105.04 |   116.30 |     116.94 |   117.00 |
|       50000 |  245.2 ms |            203,944 |   133.76 |   198.22 |   205.89 |     206.25 |   206.27 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   23.9 ms |             41,823 |    13.03 |    20.66 |    22.35 |      22.73 |    22.73 |
|        5000 |   94.4 ms |             52,988 |    46.56 |    83.05 |    90.77 |      91.55 |    91.69 |
|       10000 |  208.5 ms |             47,953 |    99.57 |   180.62 |   201.43 |     203.89 |   204.15 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 150.3 MB
  • Settled Cooldown RSS   : 72.4 MB (Clean GC release)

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
| Yatta     |      54,212 |     1.00x |     5% | 2.04ms | 2.57ms | 3.21ms |
| Raw Bun   |      68,640 |     1.27x |     4% | 1.61ms | 1.87ms | 2.66ms |
| Hono      |      57,217 |     1.06x |     8% | 1.88ms | 2.61ms | 3.52ms |
| Elysia    |      64,633 |     1.19x |     5% | 1.66ms | 2.34ms | 3.29ms |
| Express   |      26,919 |     0.50x |    14% | 3.73ms | 6.77ms | 7.81ms |
| Fastify   |      38,870 |     0.72x |    27% | 2.62ms | 4.96ms | 5.94ms |
| Koa       |      26,783 |     0.49x |    11% | 3.70ms | 6.88ms | 8.14ms |

  Yatta dispatch adds about 3.9µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 27%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
