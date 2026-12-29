# Yatta Benchmarks

> Last run: `2026-12-29T22:09:09Z` · commit [`9308ed5`](https://github.com/psrockstar098/yatta.js/commit/9308ed5f5522bed2baba4f469c0ab8e1428c5a48) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 48.2 ms
  • End-to-End Runtime Task Cost    : 0.0202 ms/op
  • Peak RSS Memory        : 85.6 MB
  • RSS Heap Memory             : 74.75 MB
  • Raw Worker IPC Round-Trip      : 0.0182 ms/op
  • Scheduler + Graph Overhead     : 0.0020 ms/op
  • Settled Cooldown RSS   : 64.2 MB (Clean GC release)
  • V8/JSC Heap Used             : 1.09 MB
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
| Yatta     |      48,819 |     1.00x |   103% | 1.76ms | 3.67ms | 3.88ms |
| Yatta Native |      67,159 |     1.38x |     2% | 1.48ms | 1.82ms | 2.21ms |
| Yatta Native Fast |      50,622 |     1.04x |     6% | 1.69ms | 3.53ms | 3.68ms |
| Yatta Native Auto |      49,807 |     1.02x |     7% | 1.68ms | 3.61ms | 3.68ms |
| Raw Bun   |      48,092 |     0.99x |    12% | 1.78ms | 3.66ms | 3.78ms |
| Hono      |      50,251 |     1.03x |    13% | 1.72ms | 3.65ms | 3.71ms |
| Elysia    |      48,739 |     1.00x |     5% | 1.77ms | 3.77ms | 3.84ms |
| Express   |      49,703 |     1.02x |    21% | 1.79ms | 3.12ms | 4.69ms |
| Fastify   |      56,363 |     1.15x |     5% | 1.72ms | 2.72ms | 3.68ms |
| Koa       |      49,267 |     1.01x |    19% | 2.12ms | 3.16ms | 4.19ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,433 |       0.78 |       0.80 |       0.80 |       0.80 |
|         100 |     0.9 ms |              112,558 |       0.50 |       0.63 |       0.88 |       0.88 |
|         500 |     1.2 ms |              419,917 |       0.95 |       1.16 |       1.18 |       1.19 |
|        1000 |     3.6 ms |              281,239 |       3.31 |       3.54 |       3.55 |       3.55 |
|        5000 |    12.5 ms |              398,691 |       9.77 |      12.35 |      12.51 |      12.54 |
|       10000 |    17.9 ms |              558,602 |      11.34 |      17.69 |      17.86 |      17.90 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.6 ms |            278,708 |     3.36 |     3.54 |     3.58 |       3.59 |     3.59 |
|        5000 |   10.3 ms |            486,937 |     7.21 |     9.96 |    10.24 |      10.26 |    10.27 |
|       10000 |   20.4 ms |            490,588 |    14.82 |    19.95 |    20.34 |      20.38 |    20.38 |
|       25000 |   42.7 ms |            585,014 |    29.33 |    40.66 |    42.62 |      42.72 |    42.73 |
|       50000 |  119.7 ms |            417,732 |    70.59 |   111.75 |   119.47 |     119.67 |   119.69 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.9 ms |            254,245 |     3.49 |     3.85 |     3.92 |       3.93 |     3.93 |
|        5000 |   14.6 ms |            342,365 |    10.22 |    14.15 |    14.57 |      14.60 |    14.60 |
|       10000 |   25.5 ms |            391,989 |    16.90 |    24.41 |    25.41 |      25.50 |    25.51 |
|       25000 |   82.1 ms |            304,346 |    45.10 |    76.91 |    81.89 |      82.12 |    82.14 |
|       50000 |  167.8 ms |            297,962 |    93.14 |   157.47 |   167.39 |     167.76 |   167.80 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   22.4 ms |             44,709 |    11.49 |    20.14 |    22.18 |      22.36 |    22.36 |
|        5000 |  115.0 ms |             43,496 |    58.11 |   104.14 |   113.97 |     114.87 |   114.95 |
|       10000 |  224.9 ms |             44,473 |   106.74 |   200.53 |   222.53 |     224.64 |   224.84 |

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
  • Raw Worker IPC Round-Trip      : 0.0182 ms/op
  • End-to-End Runtime Task Cost    : 0.0202 ms/op
  • Scheduler + Graph Overhead     : 0.0020 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,433 |       0.78 |       0.80 |       0.80 |       0.80 |
|         100 |     0.9 ms |              112,558 |       0.50 |       0.63 |       0.88 |       0.88 |
|         500 |     1.2 ms |              419,917 |       0.95 |       1.16 |       1.18 |       1.19 |
|        1000 |     3.6 ms |              281,239 |       3.31 |       3.54 |       3.55 |       3.55 |
|        5000 |    12.5 ms |              398,691 |       9.77 |      12.35 |      12.51 |      12.54 |
|       10000 |    17.9 ms |              558,602 |      11.34 |      17.69 |      17.86 |      17.90 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 74.75 MB
  • V8/JSC Heap Used             : 1.09 MB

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
  warmup 1+1: 466,329 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  warmup 1+2: 521,987 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  warmup 2+1: 657,343 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  warmup 2+2: 578,669 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 1 1+2: 576,895 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 1 2+1: 661,968 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 1 2+2: 601,145 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 1 1+1: 608,612 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 2 2+1: 560,119 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 2 2+2: 576,172 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 2 1+1: 527,937 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 2 1+2: 539,130 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 3 2+2: 565,599 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 3 1+1: 472,232 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 3 1+2: 582,413 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 3 2+1: 505,344 ops/s
| 1 CPU + 1 IO  |       2 |   18.9 ms |            527,937 |     9.77 |    18.00 |    18.69 |    18.94 |
| 1 CPU + 2 IO  |       3 |   17.3 ms |            576,895 |     9.83 |    17.12 |    17.29 |    17.33 |
| 2 CPU + 1 IO  |       3 |   17.9 ms |            560,119 |     8.42 |    16.95 |    17.58 |    17.85 |
| 2 CPU + 2 IO  |       4 |   17.4 ms |            576,172 |    10.07 |    17.14 |    17.32 |    17.35 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 3 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 48.2 ms
  • Peak Throughput Rate       : 518,472 ops/sec
  • Latency Distribution       : p50: 29.68ms | p90: 46.69ms | p99: 48.11ms | p99.9: 48.20ms | Max: 48.21ms
  • Memory (RSS)               : Baseline: 72.1 MB | Peak: 100.8 MB | Cooldown: 75.5 MB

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
|        1000 |    3.6 ms |            278,708 |     3.36 |     3.54 |     3.58 |       3.59 |     3.59 |
|        5000 |   10.3 ms |            486,937 |     7.21 |     9.96 |    10.24 |      10.26 |    10.27 |
|       10000 |   20.4 ms |            490,588 |    14.82 |    19.95 |    20.34 |      20.38 |    20.38 |
|       25000 |   42.7 ms |            585,014 |    29.33 |    40.66 |    42.62 |      42.72 |    42.73 |
|       50000 |  119.7 ms |            417,732 |    70.59 |   111.75 |   119.47 |     119.67 |   119.69 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.9 ms |            254,245 |     3.49 |     3.85 |     3.92 |       3.93 |     3.93 |
|        5000 |   14.6 ms |            342,365 |    10.22 |    14.15 |    14.57 |      14.60 |    14.60 |
|       10000 |   25.5 ms |            391,989 |    16.90 |    24.41 |    25.41 |      25.50 |    25.51 |
|       25000 |   82.1 ms |            304,346 |    45.10 |    76.91 |    81.89 |      82.12 |    82.14 |
|       50000 |  167.8 ms |            297,962 |    93.14 |   157.47 |   167.39 |     167.76 |   167.80 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   22.4 ms |             44,709 |    11.49 |    20.14 |    22.18 |      22.36 |    22.36 |
|        5000 |  115.0 ms |             43,496 |    58.11 |   104.14 |   113.97 |     114.87 |   114.95 |
|       10000 |  224.9 ms |             44,473 |   106.74 |   200.53 |   222.53 |     224.64 |   224.84 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 85.6 MB
  • Settled Cooldown RSS   : 64.2 MB (Clean GC release)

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
| Yatta     |      48,819 |     1.00x |   103% | 1.76ms | 3.67ms | 3.88ms |
| Yatta Native |      67,159 |     1.38x |     2% | 1.48ms | 1.82ms | 2.21ms |
| Yatta Native Fast |      50,622 |     1.04x |     6% | 1.69ms | 3.53ms | 3.68ms |
| Yatta Native Auto |      49,807 |     1.02x |     7% | 1.68ms | 3.61ms | 3.68ms |
| Raw Bun   |      48,092 |     0.99x |    12% | 1.78ms | 3.66ms | 3.78ms |
| Hono      |      50,251 |     1.03x |    13% | 1.72ms | 3.65ms | 3.71ms |
| Elysia    |      48,739 |     1.00x |     5% | 1.77ms | 3.77ms | 3.84ms |
| Express   |      49,703 |     1.02x |    21% | 1.79ms | 3.12ms | 4.69ms |
| Fastify   |      56,363 |     1.15x |     5% | 1.72ms | 2.72ms | 3.68ms |
| Koa       |      49,267 |     1.01x |    19% | 2.12ms | 3.16ms | 4.19ms |

  Yatta vs Raw Bun gap (1%) is inside run-to-run spread (Yatta 103%, Raw 12%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 103%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
