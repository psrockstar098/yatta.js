# Yatta Benchmarks

> Last run: `2026-12-28T15:27:04Z` · commit [`1e2d2fe`](https://github.com/psrockstar098/yatta.js/commit/1e2d2fe64ab118dfd26a77cf841c40dd938a19b5) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 66.8 ms
  • End-to-End Runtime Task Cost    : 0.0309 ms/op
  • Peak RSS Memory        : 160.4 MB
  • RSS Heap Memory             : 69.39 MB
  • Raw Worker IPC Round-Trip      : 0.0272 ms/op
  • Scheduler + Graph Overhead     : 0.0037 ms/op
  • Settled Cooldown RSS   : 64.0 MB (Clean GC release)
  • V8/JSC Heap Used             : 1.06 MB
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      59,735 |     1.00x |    20% | 1.78ms | 2.38ms | 3.51ms |
| Raw Bun   |      61,094 |     1.02x |    10% | 1.50ms | 3.44ms | 3.54ms |
| Hono      |      63,710 |     1.07x |     9% | 1.71ms | 2.14ms | 3.20ms |
| Elysia    |      70,106 |     1.17x |     8% | 1.48ms | 2.22ms | 3.37ms |
| Express   |      30,177 |     0.51x |    10% | 3.32ms | 6.12ms | 6.96ms |
| Fastify   |      42,223 |     0.71x |     8% | 2.42ms | 4.00ms | 5.43ms |
| Koa       |      30,165 |     0.50x |    11% | 3.32ms | 6.03ms | 6.95ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               16,353 |       0.32 |       0.32 |       0.32 |       0.32 |
|         100 |     0.9 ms |              107,506 |       0.33 |       0.60 |       0.63 |       0.63 |
|         500 |     1.5 ms |              323,342 |       0.77 |       1.18 |       1.23 |       1.26 |
|        1000 |     2.7 ms |              370,917 |       1.41 |       2.18 |       2.23 |       2.24 |
|        5000 |    18.1 ms |              275,890 |      10.84 |      12.95 |      13.04 |      13.07 |
|       10000 |    39.7 ms |              252,029 |      18.54 |      29.97 |      31.30 |      31.68 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.3 ms |            120,495 |     2.89 |     4.44 |     5.41 |       5.57 |     5.57 |
|        5000 |   20.7 ms |            241,631 |    10.86 |    12.67 |    13.18 |      13.21 |    13.21 |
|       10000 |   30.2 ms |            331,079 |    13.32 |    20.35 |    21.90 |      22.20 |    22.22 |
|       25000 |   68.4 ms |            365,619 |    35.26 |    45.98 |    48.57 |      48.90 |    48.93 |
|       50000 |  135.0 ms |            370,276 |    62.37 |    94.14 |   103.30 |     103.59 |   103.59 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.2 ms |            138,626 |     3.11 |     4.50 |     5.25 |       5.33 |     5.33 |
|        5000 |   26.9 ms |            185,841 |    11.77 |    16.98 |    17.55 |      17.57 |    17.58 |
|       10000 |   48.1 ms |            207,967 |    22.79 |    37.71 |    38.58 |      38.59 |    38.60 |
|       25000 |  123.0 ms |            203,199 |    57.20 |    98.68 |   106.50 |     106.92 |   106.95 |
|       50000 |  235.0 ms |            212,769 |   116.58 |   194.12 |   207.65 |     208.05 |   208.07 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   23.4 ms |             42,716 |    12.81 |    20.63 |    22.35 |      22.59 |    22.59 |
|        5000 |   98.4 ms |             50,792 |    49.95 |    85.77 |    94.37 |      95.40 |    95.50 |
|       10000 |  204.7 ms |             48,863 |    98.98 |   181.81 |   197.51 |     199.10 |   199.32 |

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
  • Raw Worker IPC Round-Trip      : 0.0272 ms/op
  • End-to-End Runtime Task Cost    : 0.0309 ms/op
  • Scheduler + Graph Overhead     : 0.0037 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               16,353 |       0.32 |       0.32 |       0.32 |       0.32 |
|         100 |     0.9 ms |              107,506 |       0.33 |       0.60 |       0.63 |       0.63 |
|         500 |     1.5 ms |              323,342 |       0.77 |       1.18 |       1.23 |       1.26 |
|        1000 |     2.7 ms |              370,917 |       1.41 |       2.18 |       2.23 |       2.24 |
|        5000 |    18.1 ms |              275,890 |      10.84 |      12.95 |      13.04 |      13.07 |
|       10000 |    39.7 ms |              252,029 |      18.54 |      29.97 |      31.30 |      31.68 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.39 MB
  • V8/JSC Heap Used             : 1.06 MB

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
| 1 CPU + 1 IO  |       2 |   49.1 ms |            203,840 |    24.85 |    36.67 |    37.93 |    38.32 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   32.1 ms |            311,329 |    16.74 |    21.57 |    21.77 |    21.87 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   26.5 ms |            377,468 |    13.69 |    21.08 |    21.21 |    21.25 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   27.6 ms |            362,385 |    13.90 |    21.19 |    21.29 |    21.30 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 66.8 ms
  • Peak Throughput Rate       : 374,345 ops/sec
  • Latency Distribution       : p50: 31.84ms | p90: 49.51ms | p99: 50.80ms | p99.9: 50.84ms | Max: 50.84ms
  • Memory (RSS)               : Baseline: 97.7 MB | Peak: 111.0 MB | Cooldown: 83.6 MB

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
|        1000 |    8.3 ms |            120,495 |     2.89 |     4.44 |     5.41 |       5.57 |     5.57 |
|        5000 |   20.7 ms |            241,631 |    10.86 |    12.67 |    13.18 |      13.21 |    13.21 |
|       10000 |   30.2 ms |            331,079 |    13.32 |    20.35 |    21.90 |      22.20 |    22.22 |
|       25000 |   68.4 ms |            365,619 |    35.26 |    45.98 |    48.57 |      48.90 |    48.93 |
|       50000 |  135.0 ms |            370,276 |    62.37 |    94.14 |   103.30 |     103.59 |   103.59 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.2 ms |            138,626 |     3.11 |     4.50 |     5.25 |       5.33 |     5.33 |
|        5000 |   26.9 ms |            185,841 |    11.77 |    16.98 |    17.55 |      17.57 |    17.58 |
|       10000 |   48.1 ms |            207,967 |    22.79 |    37.71 |    38.58 |      38.59 |    38.60 |
|       25000 |  123.0 ms |            203,199 |    57.20 |    98.68 |   106.50 |     106.92 |   106.95 |
|       50000 |  235.0 ms |            212,769 |   116.58 |   194.12 |   207.65 |     208.05 |   208.07 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   23.4 ms |             42,716 |    12.81 |    20.63 |    22.35 |      22.59 |    22.59 |
|        5000 |   98.4 ms |             50,792 |    49.95 |    85.77 |    94.37 |      95.40 |    95.50 |
|       10000 |  204.7 ms |             48,863 |    98.98 |   181.81 |   197.51 |     199.10 |   199.32 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 160.4 MB
  • Settled Cooldown RSS   : 64.0 MB (Clean GC release)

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
| Yatta     |      59,735 |     1.00x |    20% | 1.78ms | 2.38ms | 3.51ms |
| Raw Bun   |      61,094 |     1.02x |    10% | 1.50ms | 3.44ms | 3.54ms |
| Hono      |      63,710 |     1.07x |     9% | 1.71ms | 2.14ms | 3.20ms |
| Elysia    |      70,106 |     1.17x |     8% | 1.48ms | 2.22ms | 3.37ms |
| Express   |      30,177 |     0.51x |    10% | 3.32ms | 6.12ms | 6.96ms |
| Fastify   |      42,223 |     0.71x |     8% | 2.42ms | 4.00ms | 5.43ms |
| Koa       |      30,165 |     0.50x |    11% | 3.32ms | 6.03ms | 6.95ms |

  Yatta vs Raw Bun gap (2%) is inside run-to-run spread (Yatta 20%, Raw 10%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 20%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
