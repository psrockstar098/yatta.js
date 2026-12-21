# Yatta Benchmarks

> Last run: `2026-12-21T11:52:53Z` · commit [`37d6d37`](https://github.com/psrockstar098/yatta.js/commit/37d6d37c89febdf2c5f72a9d473afc7417a9581b) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 40.8 ms
  • End-to-End Runtime Task Cost    : 0.0170 ms/op
  • Peak RSS Memory        : 174.8 MB
  • RSS Heap Memory             : 67.44 MB
  • Raw Worker IPC Round-Trip      : 0.0184 ms/op
  • Scheduler + Graph Overhead     : -0.0014 ms/op
  • Settled Cooldown RSS   : 58.9 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.47 MB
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
| Yatta     |      83,400 |     1.00x |    19% | 1.10ms | 2.49ms | 2.70ms |
| Raw Bun   |      66,097 |     0.79x |    13% | 1.28ms | 2.55ms | 2.91ms |
| Hono      |      81,671 |     0.98x |    14% | 1.08ms | 2.52ms | 2.70ms |
| Elysia    |      68,094 |     0.82x |    12% | 1.27ms | 2.56ms | 2.78ms |
| Express   |      71,277 |     0.85x |     5% | 1.42ms | 2.04ms | 2.83ms |
| Fastify   |      84,931 |     1.02x |     7% | 1.22ms | 1.74ms | 2.28ms |
| Koa       |      74,824 |     0.90x |     2% | 1.38ms | 1.94ms | 2.41ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.4 ms |               23,984 |       0.20 |       0.21 |       0.21 |       0.21 |
|         100 |     0.5 ms |              192,537 |       0.19 |       0.34 |       0.36 |       0.36 |
|         500 |     0.9 ms |              587,529 |       0.41 |       0.65 |       0.69 |       0.71 |
|        1000 |     2.1 ms |              475,813 |       0.85 |       1.15 |       1.18 |       1.20 |
|        5000 |     9.1 ms |              548,397 |       5.05 |       5.95 |       6.04 |       6.07 |
|       10000 |    17.7 ms |              563,553 |       8.82 |      12.02 |      12.90 |      13.05 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.5 ms |            283,722 |     1.27 |     1.86 |     2.31 |       2.35 |     2.35 |
|        5000 |   11.6 ms |            432,499 |     5.42 |     6.35 |     7.15 |       7.17 |     7.19 |
|       10000 |   19.8 ms |            505,284 |     8.59 |    12.38 |    14.06 |      14.09 |    14.09 |
|       25000 |   42.4 ms |            589,764 |    22.56 |    32.18 |    33.56 |      33.59 |    33.59 |
|       50000 |   83.4 ms |            599,295 |    42.91 |    65.16 |    67.77 |      67.82 |    67.83 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.7 ms |            213,837 |     2.21 |     2.52 |     2.89 |       2.91 |     2.91 |
|        5000 |   11.4 ms |            439,299 |     5.62 |     8.07 |     8.40 |       8.42 |     8.42 |
|       10000 |   24.7 ms |            405,274 |    12.35 |    19.93 |    20.88 |      20.89 |    20.89 |
|       25000 |   71.2 ms |            351,030 |    34.60 |    59.32 |    62.13 |      62.14 |    62.14 |
|       50000 |  130.3 ms |            383,686 |    67.04 |   104.43 |   111.78 |     111.89 |   111.90 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.9 ms |             77,283 |     7.24 |    11.39 |    12.20 |      12.39 |    12.39 |
|        5000 |   54.9 ms |             91,148 |    29.28 |    48.02 |    52.56 |      53.35 |    53.42 |
|       10000 |  114.5 ms |             87,315 |    55.42 |   100.82 |   110.51 |     112.08 |   112.24 |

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
  • Raw Worker IPC Round-Trip      : 0.0184 ms/op
  • End-to-End Runtime Task Cost    : 0.0170 ms/op
  • Scheduler + Graph Overhead     : -0.0014 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.4 ms |               23,984 |       0.20 |       0.21 |       0.21 |       0.21 |
|         100 |     0.5 ms |              192,537 |       0.19 |       0.34 |       0.36 |       0.36 |
|         500 |     0.9 ms |              587,529 |       0.41 |       0.65 |       0.69 |       0.71 |
|        1000 |     2.1 ms |              475,813 |       0.85 |       1.15 |       1.18 |       1.20 |
|        5000 |     9.1 ms |              548,397 |       5.05 |       5.95 |       6.04 |       6.07 |
|       10000 |    17.7 ms |              563,553 |       8.82 |      12.02 |      12.90 |      13.05 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.09 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 67.44 MB
  • V8/JSC Heap Used             : 13.47 MB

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
| 1 CPU + 1 IO  |       2 |   26.7 ms |            374,816 |    13.36 |    18.13 |    18.78 |    18.91 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   18.1 ms |            551,389 |     6.42 |    12.09 |    12.65 |    12.79 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   20.1 ms |            497,415 |    10.28 |    15.45 |    16.28 |    16.29 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   16.1 ms |            622,867 |     9.61 |    11.89 |    12.04 |    12.08 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 40.8 ms
  • Peak Throughput Rate       : 612,264 ops/sec
  • Latency Distribution       : p50: 18.82ms | p90: 30.87ms | p99: 31.29ms | p99.9: 31.59ms | Max: 31.60ms
  • Memory (RSS)               : Baseline: 93.2 MB | Peak: 113.9 MB | Cooldown: 80.5 MB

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
|        1000 |    3.5 ms |            283,722 |     1.27 |     1.86 |     2.31 |       2.35 |     2.35 |
|        5000 |   11.6 ms |            432,499 |     5.42 |     6.35 |     7.15 |       7.17 |     7.19 |
|       10000 |   19.8 ms |            505,284 |     8.59 |    12.38 |    14.06 |      14.09 |    14.09 |
|       25000 |   42.4 ms |            589,764 |    22.56 |    32.18 |    33.56 |      33.59 |    33.59 |
|       50000 |   83.4 ms |            599,295 |    42.91 |    65.16 |    67.77 |      67.82 |    67.83 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.7 ms |            213,837 |     2.21 |     2.52 |     2.89 |       2.91 |     2.91 |
|        5000 |   11.4 ms |            439,299 |     5.62 |     8.07 |     8.40 |       8.42 |     8.42 |
|       10000 |   24.7 ms |            405,274 |    12.35 |    19.93 |    20.88 |      20.89 |    20.89 |
|       25000 |   71.2 ms |            351,030 |    34.60 |    59.32 |    62.13 |      62.14 |    62.14 |
|       50000 |  130.3 ms |            383,686 |    67.04 |   104.43 |   111.78 |     111.89 |   111.90 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.9 ms |             77,283 |     7.24 |    11.39 |    12.20 |      12.39 |    12.39 |
|        5000 |   54.9 ms |             91,148 |    29.28 |    48.02 |    52.56 |      53.35 |    53.42 |
|       10000 |  114.5 ms |             87,315 |    55.42 |   100.82 |   110.51 |     112.08 |   112.24 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 174.8 MB
  • Settled Cooldown RSS   : 58.9 MB (Clean GC release)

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
| Yatta     |      83,400 |     1.00x |    19% | 1.10ms | 2.49ms | 2.70ms |
| Raw Bun   |      66,097 |     0.79x |    13% | 1.28ms | 2.55ms | 2.91ms |
| Hono      |      81,671 |     0.98x |    14% | 1.08ms | 2.52ms | 2.70ms |
| Elysia    |      68,094 |     0.82x |    12% | 1.27ms | 2.56ms | 2.78ms |
| Express   |      71,277 |     0.85x |     5% | 1.42ms | 2.04ms | 2.83ms |
| Fastify   |      84,931 |     1.02x |     7% | 1.22ms | 1.74ms | 2.28ms |
| Koa       |      74,824 |     0.90x |     2% | 1.38ms | 1.94ms | 2.41ms |

  Yatta dispatch adds about -3.1µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 19%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
