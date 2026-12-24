# Yatta Benchmarks

> Last run: `2026-12-24T16:44:53Z` · commit [`4b5c2d8`](https://github.com/psrockstar098/yatta.js/commit/4b5c2d89e1cc9faf82a54ece005a9e5bf1f5226b) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 40.7 ms
  • End-to-End Runtime Task Cost    : 0.0282 ms/op
  • Peak RSS Memory        : 124.7 MB
  • RSS Heap Memory             : 69.81 MB
  • Raw Worker IPC Round-Trip      : 0.0092 ms/op
  • Scheduler + Graph Overhead     : 0.0190 ms/op
  • Settled Cooldown RSS   : 66.6 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.67 MB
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
| Yatta     |     108,793 |     1.00x |    21% | 1.00ms | 1.46ms | 1.75ms |
| Raw Bun   |     134,675 |     1.24x |     3% | 0.82ms | 0.96ms | 1.54ms |
| Hono      |     114,863 |     1.06x |     7% | 0.93ms | 1.39ms | 1.73ms |
| Elysia    |     127,206 |     1.17x |    11% | 0.83ms | 1.06ms | 1.67ms |
| Express   |      54,990 |     0.51x |    11% | 1.95ms | 2.82ms | 3.34ms |
| Fastify   |      73,995 |     0.68x |    16% | 1.42ms | 2.20ms | 2.74ms |
| Koa       |      56,424 |     0.52x |    14% | 1.90ms | 2.86ms | 4.03ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.4 ms |               22,593 |       0.22 |       0.23 |       0.23 |       0.23 |
|         100 |     0.8 ms |              130,842 |       0.25 |       0.49 |       0.49 |       0.49 |
|         500 |     1.3 ms |              396,637 |       0.55 |       0.88 |       0.91 |       0.94 |
|        1000 |     1.7 ms |              604,082 |       0.80 |       1.31 |       1.36 |       1.39 |
|        5000 |    11.5 ms |              436,623 |       6.60 |       7.83 |       7.85 |       7.86 |
|       10000 |    19.7 ms |              507,014 |      10.60 |      14.40 |      14.71 |      14.77 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.0 ms |            166,601 |     1.81 |     2.60 |     4.83 |       5.07 |     5.07 |
|        5000 |   15.3 ms |            326,662 |     7.12 |    10.22 |    10.31 |      10.37 |    10.38 |
|       10000 |   24.4 ms |            410,259 |    11.80 |    17.13 |    17.94 |      17.97 |    17.97 |
|       25000 |   39.9 ms |            626,510 |    17.15 |    26.93 |    27.89 |      27.90 |    27.90 |
|       50000 |   75.9 ms |            658,762 |    41.71 |    55.02 |    56.29 |      56.37 |    56.39 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.6 ms |            276,800 |     1.65 |     2.42 |     2.83 |       3.06 |     3.06 |
|        5000 |   15.2 ms |            329,298 |     7.21 |    10.63 |    10.90 |      10.91 |    10.91 |
|       10000 |   30.4 ms |            328,424 |    16.37 |    23.46 |    23.77 |      23.78 |    23.78 |
|       25000 |   66.3 ms |            376,839 |    32.73 |    53.95 |    57.91 |      57.94 |    57.95 |
|       50000 |  131.2 ms |            381,102 |    64.28 |   102.14 |   110.11 |     110.26 |   110.31 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.0 ms |             62,607 |     8.46 |    13.89 |    15.08 |      15.34 |    15.34 |
|        5000 |   75.4 ms |             66,339 |    39.21 |    65.57 |    71.44 |      72.36 |    72.46 |
|       10000 |  154.7 ms |             64,628 |    76.24 |   137.35 |   150.69 |     152.30 |   152.55 |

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
  • Raw Worker IPC Round-Trip      : 0.0092 ms/op
  • End-to-End Runtime Task Cost    : 0.0282 ms/op
  • Scheduler + Graph Overhead     : 0.0190 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.4 ms |               22,593 |       0.22 |       0.23 |       0.23 |       0.23 |
|         100 |     0.8 ms |              130,842 |       0.25 |       0.49 |       0.49 |       0.49 |
|         500 |     1.3 ms |              396,637 |       0.55 |       0.88 |       0.91 |       0.94 |
|        1000 |     1.7 ms |              604,082 |       0.80 |       1.31 |       1.36 |       1.39 |
|        5000 |    11.5 ms |              436,623 |       6.60 |       7.83 |       7.85 |       7.86 |
|       10000 |    19.7 ms |              507,014 |      10.60 |      14.40 |      14.71 |      14.77 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.81 MB
  • V8/JSC Heap Used             : 13.67 MB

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
| 1 CPU + 1 IO  |       2 |   30.1 ms |            332,678 |    15.42 |    20.79 |    21.62 |    21.63 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   22.9 ms |            436,438 |    10.50 |    15.60 |    16.11 |    16.28 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   21.2 ms |            471,284 |    10.16 |    15.93 |    16.62 |    16.76 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   15.8 ms |            634,875 |     9.00 |    10.85 |    10.91 |    11.28 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 40.7 ms
  • Peak Throughput Rate       : 613,891 ops/sec
  • Latency Distribution       : p50: 17.99ms | p90: 28.76ms | p99: 29.43ms | p99.9: 29.58ms | Max: 29.59ms
  • Memory (RSS)               : Baseline: 93.8 MB | Peak: 112.4 MB | Cooldown: 83.8 MB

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
|        1000 |    6.0 ms |            166,601 |     1.81 |     2.60 |     4.83 |       5.07 |     5.07 |
|        5000 |   15.3 ms |            326,662 |     7.12 |    10.22 |    10.31 |      10.37 |    10.38 |
|       10000 |   24.4 ms |            410,259 |    11.80 |    17.13 |    17.94 |      17.97 |    17.97 |
|       25000 |   39.9 ms |            626,510 |    17.15 |    26.93 |    27.89 |      27.90 |    27.90 |
|       50000 |   75.9 ms |            658,762 |    41.71 |    55.02 |    56.29 |      56.37 |    56.39 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.6 ms |            276,800 |     1.65 |     2.42 |     2.83 |       3.06 |     3.06 |
|        5000 |   15.2 ms |            329,298 |     7.21 |    10.63 |    10.90 |      10.91 |    10.91 |
|       10000 |   30.4 ms |            328,424 |    16.37 |    23.46 |    23.77 |      23.78 |    23.78 |
|       25000 |   66.3 ms |            376,839 |    32.73 |    53.95 |    57.91 |      57.94 |    57.95 |
|       50000 |  131.2 ms |            381,102 |    64.28 |   102.14 |   110.11 |     110.26 |   110.31 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.0 ms |             62,607 |     8.46 |    13.89 |    15.08 |      15.34 |    15.34 |
|        5000 |   75.4 ms |             66,339 |    39.21 |    65.57 |    71.44 |      72.36 |    72.46 |
|       10000 |  154.7 ms |             64,628 |    76.24 |   137.35 |   150.69 |     152.30 |   152.55 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 124.7 MB
  • Settled Cooldown RSS   : 66.6 MB (Clean GC release)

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
| Yatta     |     108,793 |     1.00x |    21% | 1.00ms | 1.46ms | 1.75ms |
| Raw Bun   |     134,675 |     1.24x |     3% | 0.82ms | 0.96ms | 1.54ms |
| Hono      |     114,863 |     1.06x |     7% | 0.93ms | 1.39ms | 1.73ms |
| Elysia    |     127,206 |     1.17x |    11% | 0.83ms | 1.06ms | 1.67ms |
| Express   |      54,990 |     0.51x |    11% | 1.95ms | 2.82ms | 3.34ms |
| Fastify   |      73,995 |     0.68x |    16% | 1.42ms | 2.20ms | 2.74ms |
| Koa       |      56,424 |     0.52x |    14% | 1.90ms | 2.86ms | 4.03ms |

  Yatta dispatch adds about 1.8µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 21%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
