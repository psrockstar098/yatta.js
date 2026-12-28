# Yatta Benchmarks

> Last run: `2026-12-28T17:39:19Z` · commit [`9efd3a7`](https://github.com/psrockstar098/yatta.js/commit/9efd3a76d1b86535f5b1bbfcaed3957b4ce44a97) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 72.8 ms
  • End-to-End Runtime Task Cost    : 0.0309 ms/op
  • Peak RSS Memory        : 172.3 MB
  • RSS Heap Memory             : 69.73 MB
  • Raw Worker IPC Round-Trip      : 0.0288 ms/op
  • Scheduler + Graph Overhead     : 0.0021 ms/op
  • Settled Cooldown RSS   : 64.4 MB (Clean GC release)
  • V8/JSC Heap Used             : 1.07 MB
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
| Yatta     |      58,085 |     1.00x |     5% | 1.90ms | 2.29ms | 2.70ms |
| Raw Bun   |      67,192 |     1.16x |     9% | 1.51ms | 2.62ms | 3.48ms |
| Hono      |      61,062 |     1.05x |    12% | 1.78ms | 2.30ms | 3.28ms |
| Elysia    |      64,889 |     1.12x |    29% | 1.54ms | 2.64ms | 3.55ms |
| Express   |      27,882 |     0.48x |    15% | 3.42ms | 6.59ms | 7.52ms |
| Fastify   |      41,739 |     0.72x |    21% | 2.48ms | 3.73ms | 5.36ms |
| Koa       |      29,441 |     0.51x |     6% | 3.34ms | 6.34ms | 7.19ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,242 |       0.32 |       0.32 |       0.32 |       0.32 |
|         100 |     0.8 ms |              131,032 |       0.27 |       0.47 |       0.50 |       0.50 |
|         500 |     1.9 ms |              263,910 |       0.76 |       1.22 |       1.29 |       1.33 |
|        1000 |     3.0 ms |              329,825 |       1.31 |       2.01 |       2.08 |       2.11 |
|        5000 |    16.5 ms |              302,251 |       9.13 |      10.88 |      11.12 |      11.20 |
|       10000 |    34.3 ms |              291,140 |      17.68 |      25.01 |      25.09 |      25.19 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.0 ms |            125,132 |     2.97 |     3.66 |     5.21 |       5.35 |     5.35 |
|        5000 |   24.6 ms |            203,056 |    10.98 |    14.95 |    15.22 |      15.26 |    15.26 |
|       10000 |   34.0 ms |            293,986 |    18.13 |    24.50 |    25.22 |      25.54 |    25.57 |
|       25000 |   84.6 ms |            295,549 |    39.30 |    58.53 |    61.09 |      61.17 |    61.17 |
|       50000 |  153.3 ms |            326,128 |    70.16 |   114.78 |   123.58 |     123.91 |   123.92 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.7 ms |            148,845 |     3.20 |     4.87 |     5.70 |       5.79 |     5.79 |
|        5000 |   24.1 ms |            207,594 |    11.72 |    17.50 |    18.17 |      18.18 |    18.18 |
|       10000 |   47.5 ms |            210,555 |    24.84 |    35.33 |    35.90 |      36.13 |    36.18 |
|       25000 |  108.7 ms |            229,898 |    57.02 |    89.31 |    92.85 |      93.04 |    93.10 |
|       50000 |  209.1 ms |            239,073 |   109.63 |   168.98 |   177.84 |     178.14 |   178.28 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   29.3 ms |             34,110 |    18.34 |    26.32 |    28.09 |      28.37 |    28.37 |
|        5000 |   93.3 ms |             53,576 |    47.51 |    82.90 |    90.43 |      91.27 |    91.36 |
|       10000 |  192.4 ms |             51,973 |    93.34 |   168.95 |   185.26 |     186.97 |   187.19 |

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
  • Raw Worker IPC Round-Trip      : 0.0288 ms/op
  • End-to-End Runtime Task Cost    : 0.0309 ms/op
  • Scheduler + Graph Overhead     : 0.0021 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,242 |       0.32 |       0.32 |       0.32 |       0.32 |
|         100 |     0.8 ms |              131,032 |       0.27 |       0.47 |       0.50 |       0.50 |
|         500 |     1.9 ms |              263,910 |       0.76 |       1.22 |       1.29 |       1.33 |
|        1000 |     3.0 ms |              329,825 |       1.31 |       2.01 |       2.08 |       2.11 |
|        5000 |    16.5 ms |              302,251 |       9.13 |      10.88 |      11.12 |      11.20 |
|       10000 |    34.3 ms |              291,140 |      17.68 |      25.01 |      25.09 |      25.19 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.73 MB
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
| 1 CPU + 1 IO  |       2 |   46.6 ms |            214,815 |    22.19 |    30.10 |    30.19 |    30.22 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   39.5 ms |            252,969 |    21.93 |    30.15 |    30.19 |    30.22 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   34.5 ms |            289,607 |    18.49 |    27.06 |    27.99 |    28.37 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   26.8 ms |            373,226 |    14.19 |    19.42 |    19.45 |    19.45 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 72.8 ms
  • Peak Throughput Rate       : 343,439 ops/sec
  • Latency Distribution       : p50: 37.78ms | p90: 58.15ms | p99: 58.66ms | p99.9: 58.94ms | Max: 58.98ms
  • Memory (RSS)               : Baseline: 94.9 MB | Peak: 109.1 MB | Cooldown: 83.8 MB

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
|        1000 |    8.0 ms |            125,132 |     2.97 |     3.66 |     5.21 |       5.35 |     5.35 |
|        5000 |   24.6 ms |            203,056 |    10.98 |    14.95 |    15.22 |      15.26 |    15.26 |
|       10000 |   34.0 ms |            293,986 |    18.13 |    24.50 |    25.22 |      25.54 |    25.57 |
|       25000 |   84.6 ms |            295,549 |    39.30 |    58.53 |    61.09 |      61.17 |    61.17 |
|       50000 |  153.3 ms |            326,128 |    70.16 |   114.78 |   123.58 |     123.91 |   123.92 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.7 ms |            148,845 |     3.20 |     4.87 |     5.70 |       5.79 |     5.79 |
|        5000 |   24.1 ms |            207,594 |    11.72 |    17.50 |    18.17 |      18.18 |    18.18 |
|       10000 |   47.5 ms |            210,555 |    24.84 |    35.33 |    35.90 |      36.13 |    36.18 |
|       25000 |  108.7 ms |            229,898 |    57.02 |    89.31 |    92.85 |      93.04 |    93.10 |
|       50000 |  209.1 ms |            239,073 |   109.63 |   168.98 |   177.84 |     178.14 |   178.28 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   29.3 ms |             34,110 |    18.34 |    26.32 |    28.09 |      28.37 |    28.37 |
|        5000 |   93.3 ms |             53,576 |    47.51 |    82.90 |    90.43 |      91.27 |    91.36 |
|       10000 |  192.4 ms |             51,973 |    93.34 |   168.95 |   185.26 |     186.97 |   187.19 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 172.3 MB
  • Settled Cooldown RSS   : 64.4 MB (Clean GC release)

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
| Yatta     |      58,085 |     1.00x |     5% | 1.90ms | 2.29ms | 2.70ms |
| Raw Bun   |      67,192 |     1.16x |     9% | 1.51ms | 2.62ms | 3.48ms |
| Hono      |      61,062 |     1.05x |    12% | 1.78ms | 2.30ms | 3.28ms |
| Elysia    |      64,889 |     1.12x |    29% | 1.54ms | 2.64ms | 3.55ms |
| Express   |      27,882 |     0.48x |    15% | 3.42ms | 6.59ms | 7.52ms |
| Fastify   |      41,739 |     0.72x |    21% | 2.48ms | 3.73ms | 5.36ms |
| Koa       |      29,441 |     0.51x |     6% | 3.34ms | 6.34ms | 7.19ms |

  Yatta dispatch adds about 2.3µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 29%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
