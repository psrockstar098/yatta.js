# Yatta Benchmarks

> Last run: `2026-12-28T12:27:35Z` · commit [`24611d7`](https://github.com/psrockstar098/yatta.js/commit/24611d71fa83158aff81940741f1f1b01103fe38) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 84.8 ms
  • End-to-End Runtime Task Cost    : 0.0183 ms/op
  • Peak RSS Memory        : 153.0 MB
  • RSS Heap Memory             : 69.37 MB
  • Raw Worker IPC Round-Trip      : 0.0169 ms/op
  • Scheduler + Graph Overhead     : 0.0014 ms/op
  • Settled Cooldown RSS   : 113.7 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.77 MB
  • Worker Fleet Event Loop Lag : 10.17 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      82,895 |     1.00x |     7% | 1.27ms | 1.71ms | 2.06ms |
| Raw Bun   |      73,996 |     0.89x |    16% | 1.19ms | 2.79ms | 3.20ms |
| Hono      |      87,433 |     1.05x |    12% | 1.22ms | 1.66ms | 2.05ms |
| Elysia    |      80,387 |     0.97x |     9% | 1.18ms | 2.56ms | 2.86ms |
| Express   |      49,951 |     0.60x |     6% | 2.01ms | 3.17ms | 4.12ms |
| Fastify   |      64,630 |     0.78x |    12% | 1.55ms | 2.47ms | 3.08ms |
| Koa       |      56,163 |     0.68x |     9% | 1.80ms | 2.75ms | 3.41ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,955 |       0.37 |       0.38 |       0.38 |       0.38 |
|         100 |     0.4 ms |              276,510 |       0.12 |       0.30 |       0.32 |       0.32 |
|         500 |     1.0 ms |              494,344 |       0.52 |       0.83 |       0.87 |       0.89 |
|        1000 |     2.9 ms |              339,369 |       1.25 |       2.60 |       2.70 |       2.74 |
|        5000 |    21.2 ms |              235,946 |      13.27 |      15.40 |      15.44 |      15.45 |
|       10000 |    30.7 ms |              325,994 |      17.25 |      24.07 |      24.23 |      24.24 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.4 ms |            226,059 |     1.84 |     2.20 |     2.83 |       2.89 |     2.89 |
|        5000 |   21.9 ms |            228,089 |    12.69 |    15.52 |    15.98 |      16.00 |    16.00 |
|       10000 |   46.6 ms |            214,780 |    23.93 |    33.86 |    34.98 |      34.99 |    34.99 |
|       25000 |   80.7 ms |            309,604 |    49.49 |    59.96 |    61.95 |      61.98 |    61.98 |
|       50000 |  118.3 ms |            422,769 |    66.62 |    81.87 |    88.29 |      88.51 |    88.53 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.9 ms |            145,600 |     2.56 |     3.29 |     3.92 |       3.94 |     3.94 |
|        5000 |   23.1 ms |            216,202 |    13.00 |    18.15 |    18.24 |      18.26 |    18.26 |
|       10000 |   36.4 ms |            274,517 |    17.90 |    29.06 |    30.91 |      30.98 |    30.98 |
|       25000 |   97.7 ms |            255,800 |    50.60 |    79.68 |    84.16 |      84.28 |    84.29 |
|       50000 |  192.6 ms |            259,633 |   102.49 |   160.22 |   168.72 |     168.99 |   169.18 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   19.8 ms |             50,596 |    11.99 |    16.88 |    18.77 |      18.98 |    18.98 |
|        5000 |   70.7 ms |             70,705 |    37.96 |    58.20 |    63.23 |      64.18 |    64.26 |
|       10000 |  134.6 ms |             74,291 |    65.10 |   113.66 |   130.01 |     131.22 |   131.41 |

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
  • Raw Worker IPC Round-Trip      : 0.0169 ms/op
  • End-to-End Runtime Task Cost    : 0.0183 ms/op
  • Scheduler + Graph Overhead     : 0.0014 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,955 |       0.37 |       0.38 |       0.38 |       0.38 |
|         100 |     0.4 ms |              276,510 |       0.12 |       0.30 |       0.32 |       0.32 |
|         500 |     1.0 ms |              494,344 |       0.52 |       0.83 |       0.87 |       0.89 |
|        1000 |     2.9 ms |              339,369 |       1.25 |       2.60 |       2.70 |       2.74 |
|        5000 |    21.2 ms |              235,946 |      13.27 |      15.40 |      15.44 |      15.45 |
|       10000 |    30.7 ms |              325,994 |      17.25 |      24.07 |      24.23 |      24.24 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.17 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.37 MB
  • V8/JSC Heap Used             : 13.77 MB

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
| 1 CPU + 1 IO  |       2 |   44.8 ms |            223,134 |    23.69 |    33.85 |    34.01 |    34.44 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   42.0 ms |            237,952 |    27.53 |    32.67 |    33.06 |    33.14 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   25.2 ms |            396,815 |    12.55 |    17.18 |    17.45 |    17.61 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   30.6 ms |            327,079 |    14.64 |    23.59 |    23.77 |    23.82 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 84.8 ms
  • Peak Throughput Rate       : 294,966 ops/sec
  • Latency Distribution       : p50: 47.49ms | p90: 66.11ms | p99: 66.56ms | p99.9: 66.80ms | Max: 66.83ms
  • Memory (RSS)               : Baseline: 97.7 MB | Peak: 110.6 MB | Cooldown: 82.4 MB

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
|        1000 |    4.4 ms |            226,059 |     1.84 |     2.20 |     2.83 |       2.89 |     2.89 |
|        5000 |   21.9 ms |            228,089 |    12.69 |    15.52 |    15.98 |      16.00 |    16.00 |
|       10000 |   46.6 ms |            214,780 |    23.93 |    33.86 |    34.98 |      34.99 |    34.99 |
|       25000 |   80.7 ms |            309,604 |    49.49 |    59.96 |    61.95 |      61.98 |    61.98 |
|       50000 |  118.3 ms |            422,769 |    66.62 |    81.87 |    88.29 |      88.51 |    88.53 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.9 ms |            145,600 |     2.56 |     3.29 |     3.92 |       3.94 |     3.94 |
|        5000 |   23.1 ms |            216,202 |    13.00 |    18.15 |    18.24 |      18.26 |    18.26 |
|       10000 |   36.4 ms |            274,517 |    17.90 |    29.06 |    30.91 |      30.98 |    30.98 |
|       25000 |   97.7 ms |            255,800 |    50.60 |    79.68 |    84.16 |      84.28 |    84.29 |
|       50000 |  192.6 ms |            259,633 |   102.49 |   160.22 |   168.72 |     168.99 |   169.18 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   19.8 ms |             50,596 |    11.99 |    16.88 |    18.77 |      18.98 |    18.98 |
|        5000 |   70.7 ms |             70,705 |    37.96 |    58.20 |    63.23 |      64.18 |    64.26 |
|       10000 |  134.6 ms |             74,291 |    65.10 |   113.66 |   130.01 |     131.22 |   131.41 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 153.0 MB
  • Settled Cooldown RSS   : 113.7 MB (Clean GC release)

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
| Yatta     |      82,895 |     1.00x |     7% | 1.27ms | 1.71ms | 2.06ms |
| Raw Bun   |      73,996 |     0.89x |    16% | 1.19ms | 2.79ms | 3.20ms |
| Hono      |      87,433 |     1.05x |    12% | 1.22ms | 1.66ms | 2.05ms |
| Elysia    |      80,387 |     0.97x |     9% | 1.18ms | 2.56ms | 2.86ms |
| Express   |      49,951 |     0.60x |     6% | 2.01ms | 3.17ms | 4.12ms |
| Fastify   |      64,630 |     0.78x |    12% | 1.55ms | 2.47ms | 3.08ms |
| Koa       |      56,163 |     0.68x |     9% | 1.80ms | 2.75ms | 3.41ms |

  Yatta vs Raw Bun gap (11%) is inside run-to-run spread (Yatta 7%, Raw 16%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 16%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
