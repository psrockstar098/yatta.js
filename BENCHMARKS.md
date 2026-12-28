# Yatta Benchmarks

> Last run: `2026-12-28T18:26:05Z` · commit [`d9374e6`](https://github.com/psrockstar098/yatta.js/commit/d9374e638b32d4842fac24d29a1b85186cdd55e1) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 84.5 ms
  • End-to-End Runtime Task Cost    : 0.0338 ms/op
  • Peak RSS Memory        : 160.6 MB
  • RSS Heap Memory             : 70.13 MB
  • Raw Worker IPC Round-Trip      : 0.0298 ms/op
  • Scheduler + Graph Overhead     : 0.0040 ms/op
  • Settled Cooldown RSS   : 69.6 MB (Clean GC release)
  • V8/JSC Heap Used             : 1.06 MB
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
| Yatta     |      58,223 |     1.00x |     5% | 1.88ms | 2.25ms | 2.88ms |
| Raw Bun   |      66,892 |     1.15x |    41% | 1.53ms | 2.51ms | 3.55ms |
| Hono      |      60,429 |     1.04x |    40% | 1.76ms | 2.39ms | 3.42ms |
| Elysia    |      66,736 |     1.15x |    20% | 1.56ms | 2.33ms | 3.48ms |
| Express   |      27,649 |     0.47x |    12% | 3.57ms | 6.55ms | 7.59ms |
| Fastify   |      38,997 |     0.67x |     4% | 2.47ms | 4.93ms | 5.62ms |
| Koa       |      28,607 |     0.49x |    10% | 3.50ms | 6.46ms | 7.61ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,666 |       0.40 |       0.42 |       0.42 |       0.42 |
|         100 |     0.8 ms |              133,310 |       0.39 |       0.62 |       0.65 |       0.65 |
|         500 |     1.7 ms |              290,103 |       0.79 |       1.01 |       1.05 |       1.16 |
|        1000 |     3.1 ms |              318,099 |       1.50 |       2.54 |       2.60 |       2.63 |
|        5000 |    19.7 ms |              254,188 |      10.85 |      13.16 |      13.49 |      13.59 |
|       10000 |    42.8 ms |              233,794 |      21.59 |      31.90 |      33.12 |      33.20 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   11.0 ms |             90,936 |     4.98 |     6.81 |     9.03 |       9.19 |     9.19 |
|        5000 |   21.5 ms |            232,822 |    11.59 |    13.41 |    13.58 |      13.67 |    13.69 |
|       10000 |   42.1 ms |            237,741 |    21.13 |    26.61 |    27.66 |      27.93 |    27.93 |
|       25000 |   65.9 ms |            379,269 |    32.82 |    43.58 |    45.93 |      46.08 |    46.08 |
|       50000 |  163.7 ms |            305,393 |    80.86 |   123.67 |   131.00 |     131.33 |   131.47 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.4 ms |            134,496 |     3.52 |     5.27 |     5.85 |       6.11 |     6.11 |
|        5000 |   21.1 ms |            237,475 |     9.78 |    14.32 |    14.47 |      14.53 |    14.53 |
|       10000 |   54.6 ms |            183,034 |    30.38 |    43.06 |    45.15 |      45.17 |    45.17 |
|       25000 |  132.2 ms |            189,094 |    69.14 |   108.90 |   116.79 |     116.85 |   116.86 |
|       50000 |  246.2 ms |            203,125 |   112.22 |   195.90 |   214.87 |     215.67 |   215.71 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   27.1 ms |             36,835 |    14.48 |    24.17 |    25.77 |      26.05 |    26.05 |
|        5000 |   95.0 ms |             52,649 |    47.75 |    82.19 |    91.23 |      92.26 |    92.36 |
|       10000 |  205.3 ms |             48,720 |   100.28 |   172.70 |   198.01 |     199.94 |   200.23 |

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
  • Raw Worker IPC Round-Trip      : 0.0298 ms/op
  • End-to-End Runtime Task Cost    : 0.0338 ms/op
  • Scheduler + Graph Overhead     : 0.0040 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,666 |       0.40 |       0.42 |       0.42 |       0.42 |
|         100 |     0.8 ms |              133,310 |       0.39 |       0.62 |       0.65 |       0.65 |
|         500 |     1.7 ms |              290,103 |       0.79 |       1.01 |       1.05 |       1.16 |
|        1000 |     3.1 ms |              318,099 |       1.50 |       2.54 |       2.60 |       2.63 |
|        5000 |    19.7 ms |              254,188 |      10.85 |      13.16 |      13.49 |      13.59 |
|       10000 |    42.8 ms |              233,794 |      21.59 |      31.90 |      33.12 |      33.20 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 70.13 MB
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
| 1 CPU + 1 IO  |       2 |   50.5 ms |            198,194 |    25.89 |    38.38 |    38.48 |    38.51 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   35.6 ms |            281,151 |    16.70 |    24.86 |    24.89 |    24.90 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   26.8 ms |            372,779 |    14.21 |    20.21 |    20.43 |    20.46 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   28.8 ms |            347,725 |    15.55 |    20.59 |    21.42 |    21.51 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 84.5 ms
  • Peak Throughput Rate       : 295,761 ops/sec
  • Latency Distribution       : p50: 40.20ms | p90: 65.50ms | p99: 66.24ms | p99.9: 66.25ms | Max: 66.25ms
  • Memory (RSS)               : Baseline: 91.6 MB | Peak: 108.3 MB | Cooldown: 75.0 MB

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
|        1000 |   11.0 ms |             90,936 |     4.98 |     6.81 |     9.03 |       9.19 |     9.19 |
|        5000 |   21.5 ms |            232,822 |    11.59 |    13.41 |    13.58 |      13.67 |    13.69 |
|       10000 |   42.1 ms |            237,741 |    21.13 |    26.61 |    27.66 |      27.93 |    27.93 |
|       25000 |   65.9 ms |            379,269 |    32.82 |    43.58 |    45.93 |      46.08 |    46.08 |
|       50000 |  163.7 ms |            305,393 |    80.86 |   123.67 |   131.00 |     131.33 |   131.47 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.4 ms |            134,496 |     3.52 |     5.27 |     5.85 |       6.11 |     6.11 |
|        5000 |   21.1 ms |            237,475 |     9.78 |    14.32 |    14.47 |      14.53 |    14.53 |
|       10000 |   54.6 ms |            183,034 |    30.38 |    43.06 |    45.15 |      45.17 |    45.17 |
|       25000 |  132.2 ms |            189,094 |    69.14 |   108.90 |   116.79 |     116.85 |   116.86 |
|       50000 |  246.2 ms |            203,125 |   112.22 |   195.90 |   214.87 |     215.67 |   215.71 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   27.1 ms |             36,835 |    14.48 |    24.17 |    25.77 |      26.05 |    26.05 |
|        5000 |   95.0 ms |             52,649 |    47.75 |    82.19 |    91.23 |      92.26 |    92.36 |
|       10000 |  205.3 ms |             48,720 |   100.28 |   172.70 |   198.01 |     199.94 |   200.23 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 160.6 MB
  • Settled Cooldown RSS   : 69.6 MB (Clean GC release)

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
| Yatta     |      58,223 |     1.00x |     5% | 1.88ms | 2.25ms | 2.88ms |
| Raw Bun   |      66,892 |     1.15x |    41% | 1.53ms | 2.51ms | 3.55ms |
| Hono      |      60,429 |     1.04x |    40% | 1.76ms | 2.39ms | 3.42ms |
| Elysia    |      66,736 |     1.15x |    20% | 1.56ms | 2.33ms | 3.48ms |
| Express   |      27,649 |     0.47x |    12% | 3.57ms | 6.55ms | 7.59ms |
| Fastify   |      38,997 |     0.67x |     4% | 2.47ms | 4.93ms | 5.62ms |
| Koa       |      28,607 |     0.49x |    10% | 3.50ms | 6.46ms | 7.61ms |

  Yatta vs Raw Bun gap (15%) is inside run-to-run spread (Yatta 5%, Raw 41%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 41%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
