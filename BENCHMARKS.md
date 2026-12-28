# Yatta Benchmarks

> Last run: `2026-12-28T16:54:43Z` · commit [`fe5531b`](https://github.com/psrockstar098/yatta.js/commit/fe5531b72c14faaf6c0319aae558fe495d7c89db) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 65.1 ms
  • End-to-End Runtime Task Cost    : 0.0240 ms/op
  • Peak RSS Memory        : 159.7 MB
  • RSS Heap Memory             : 65.68 MB
  • Raw Worker IPC Round-Trip      : 0.0234 ms/op
  • Scheduler + Graph Overhead     : 0.0006 ms/op
  • Settled Cooldown RSS   : 124.6 MB (Clean GC release)
  • V8/JSC Heap Used             : 7.82 MB
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      85,801 |     1.00x |     8% | 1.30ms | 2.03ms | 2.26ms |
| Raw Bun   |     102,538 |     1.20x |    37% | 1.09ms | 1.50ms | 2.09ms |
| Hono      |      90,400 |     1.05x |    38% | 1.27ms | 1.56ms | 2.18ms |
| Elysia    |      99,967 |     1.17x |    13% | 1.11ms | 1.67ms | 2.15ms |
| Express   |      43,594 |     0.51x |     9% | 2.38ms | 3.84ms | 4.74ms |
| Fastify   |      57,851 |     0.67x |    11% | 1.78ms | 3.04ms | 3.95ms |
| Koa       |      43,911 |     0.51x |     4% | 2.36ms | 3.85ms | 5.03ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               15,872 |       0.31 |       0.33 |       0.33 |       0.33 |
|         100 |     1.0 ms |               97,142 |       0.32 |       0.66 |       0.67 |       0.67 |
|         500 |     1.5 ms |              329,771 |       0.71 |       1.18 |       1.24 |       1.27 |
|        1000 |     3.0 ms |              338,219 |       1.33 |       2.19 |       2.30 |       2.33 |
|        5000 |    17.2 ms |              291,539 |      10.61 |      12.00 |      12.07 |      12.10 |
|       10000 |    29.7 ms |              336,823 |      15.23 |      22.23 |      22.69 |      22.79 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.5 ms |            105,796 |     3.99 |     4.74 |     5.39 |       5.80 |     5.80 |
|        5000 |   20.6 ms |            242,950 |     9.50 |    11.85 |    12.20 |      12.22 |    12.22 |
|       10000 |   33.4 ms |            299,052 |    15.00 |    22.20 |    23.37 |      23.39 |    23.39 |
|       25000 |   59.7 ms |            418,534 |    29.14 |    41.70 |    42.84 |      43.32 |    43.33 |
|       50000 |   95.8 ms |            521,984 |    44.10 |    63.51 |    68.15 |      68.29 |    68.30 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.9 ms |            145,582 |     2.80 |     3.26 |     3.56 |       3.74 |     3.74 |
|        5000 |   20.0 ms |            250,556 |     9.60 |    13.40 |    13.88 |      13.88 |    13.88 |
|       10000 |   40.4 ms |            247,284 |    19.97 |    31.09 |    32.73 |      32.74 |    32.74 |
|       25000 |  103.6 ms |            241,250 |    48.46 |    81.06 |    85.92 |      86.00 |    86.00 |
|       50000 |  168.9 ms |            295,967 |    90.91 |   129.62 |   139.95 |     141.62 |   141.64 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   21.4 ms |             46,795 |    11.59 |    18.68 |    20.06 |      20.38 |    20.38 |
|        5000 |   88.5 ms |             56,524 |    45.02 |    74.11 |    84.19 |      85.53 |    85.65 |
|       10000 |  184.0 ms |             54,359 |    88.66 |   159.55 |   177.17 |     179.79 |   180.09 |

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
  • Raw Worker IPC Round-Trip      : 0.0234 ms/op
  • End-to-End Runtime Task Cost    : 0.0240 ms/op
  • Scheduler + Graph Overhead     : 0.0006 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               15,872 |       0.31 |       0.33 |       0.33 |       0.33 |
|         100 |     1.0 ms |               97,142 |       0.32 |       0.66 |       0.67 |       0.67 |
|         500 |     1.5 ms |              329,771 |       0.71 |       1.18 |       1.24 |       1.27 |
|        1000 |     3.0 ms |              338,219 |       1.33 |       2.19 |       2.30 |       2.33 |
|        5000 |    17.2 ms |              291,539 |      10.61 |      12.00 |      12.07 |      12.10 |
|       10000 |    29.7 ms |              336,823 |      15.23 |      22.23 |      22.69 |      22.79 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 65.68 MB
  • V8/JSC Heap Used             : 7.82 MB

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
| 1 CPU + 1 IO  |       2 |   47.6 ms |            210,132 |    21.64 |    34.62 |    34.75 |    35.04 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   31.0 ms |            322,251 |    18.07 |    21.49 |    22.43 |    22.47 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   32.8 ms |            304,807 |    15.30 |    23.98 |    24.86 |    24.96 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   22.7 ms |            439,817 |    11.98 |    17.46 |    17.64 |    17.79 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 65.1 ms
  • Peak Throughput Rate       : 383,969 ops/sec
  • Latency Distribution       : p50: 29.33ms | p90: 46.62ms | p99: 47.82ms | p99.9: 47.96ms | Max: 47.98ms
  • Memory (RSS)               : Baseline: 96.0 MB | Peak: 110.9 MB | Cooldown: 84.0 MB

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
|        1000 |    9.5 ms |            105,796 |     3.99 |     4.74 |     5.39 |       5.80 |     5.80 |
|        5000 |   20.6 ms |            242,950 |     9.50 |    11.85 |    12.20 |      12.22 |    12.22 |
|       10000 |   33.4 ms |            299,052 |    15.00 |    22.20 |    23.37 |      23.39 |    23.39 |
|       25000 |   59.7 ms |            418,534 |    29.14 |    41.70 |    42.84 |      43.32 |    43.33 |
|       50000 |   95.8 ms |            521,984 |    44.10 |    63.51 |    68.15 |      68.29 |    68.30 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.9 ms |            145,582 |     2.80 |     3.26 |     3.56 |       3.74 |     3.74 |
|        5000 |   20.0 ms |            250,556 |     9.60 |    13.40 |    13.88 |      13.88 |    13.88 |
|       10000 |   40.4 ms |            247,284 |    19.97 |    31.09 |    32.73 |      32.74 |    32.74 |
|       25000 |  103.6 ms |            241,250 |    48.46 |    81.06 |    85.92 |      86.00 |    86.00 |
|       50000 |  168.9 ms |            295,967 |    90.91 |   129.62 |   139.95 |     141.62 |   141.64 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   21.4 ms |             46,795 |    11.59 |    18.68 |    20.06 |      20.38 |    20.38 |
|        5000 |   88.5 ms |             56,524 |    45.02 |    74.11 |    84.19 |      85.53 |    85.65 |
|       10000 |  184.0 ms |             54,359 |    88.66 |   159.55 |   177.17 |     179.79 |   180.09 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 159.7 MB
  • Settled Cooldown RSS   : 124.6 MB (Clean GC release)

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
| Yatta     |      85,801 |     1.00x |     8% | 1.30ms | 2.03ms | 2.26ms |
| Raw Bun   |     102,538 |     1.20x |    37% | 1.09ms | 1.50ms | 2.09ms |
| Hono      |      90,400 |     1.05x |    38% | 1.27ms | 1.56ms | 2.18ms |
| Elysia    |      99,967 |     1.17x |    13% | 1.11ms | 1.67ms | 2.15ms |
| Express   |      43,594 |     0.51x |     9% | 2.38ms | 3.84ms | 4.74ms |
| Fastify   |      57,851 |     0.67x |    11% | 1.78ms | 3.04ms | 3.95ms |
| Koa       |      43,911 |     0.51x |     4% | 2.36ms | 3.85ms | 5.03ms |

  Yatta vs Raw Bun gap (20%) is inside run-to-run spread (Yatta 8%, Raw 37%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 38%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
