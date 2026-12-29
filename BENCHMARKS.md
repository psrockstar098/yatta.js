# Yatta Benchmarks

> Last run: `2026-12-29T23:25:32Z` · commit [`65a5b4c`](https://github.com/psrockstar098/yatta.js/commit/65a5b4cc0cce8e94fc75d1a008cc0ecd933c19ae) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 36.9 ms
  • End-to-End Runtime Task Cost    : 0.0175 ms/op
  • Peak RSS Memory        : 91.1 MB
  • RSS Heap Memory             : 73.90 MB
  • Raw Worker IPC Round-Trip      : 0.0167 ms/op
  • Scheduler + Graph Overhead     : 0.0008 ms/op
  • Settled Cooldown RSS   : 63.9 MB (Clean GC release)
  • V8/JSC Heap Used             : 1.08 MB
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
| Yatta     |      56,125 |     1.00x |    97% | 1.51ms | 3.13ms | 3.34ms |
| Yatta Native |      76,102 |     1.36x |     3% | 1.30ms | 1.57ms | 1.98ms |
| Yatta Native Fast |      54,489 |     0.97x |     5% | 1.64ms | 3.09ms | 3.15ms |
| Yatta Native Auto |      55,607 |     0.99x |     2% | 1.57ms | 3.13ms | 3.19ms |
| Raw Bun   |      55,498 |     0.99x |     3% | 1.51ms | 3.09ms | 3.55ms |
| Hono      |      56,652 |     1.01x |     4% | 1.49ms | 3.08ms | 3.21ms |
| Elysia    |      55,543 |     0.99x |     4% | 1.54ms | 3.15ms | 3.22ms |
| Express   |      63,925 |     1.14x |    14% | 1.38ms | 2.60ms | 4.30ms |
| Fastify   |      74,324 |     1.32x |    12% | 1.21ms | 2.55ms | 3.11ms |
| Koa       |      65,911 |     1.17x |    29% | 1.51ms | 2.35ms | 3.14ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,789 |       0.62 |       0.78 |       0.78 |       0.78 |
|         100 |     0.4 ms |              230,821 |       0.28 |       0.31 |       0.43 |       0.43 |
|         500 |     0.9 ms |              552,235 |       0.82 |       0.90 |       0.90 |       0.90 |
|        1000 |     2.2 ms |              463,622 |       1.99 |       2.14 |       2.15 |       2.16 |
|        5000 |     9.9 ms |              506,716 |       7.82 |       9.79 |       9.85 |       9.87 |
|       10000 |    13.2 ms |              756,016 |       9.04 |      13.07 |      13.20 |      13.23 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.3 ms |            304,472 |     3.08 |     3.24 |     3.28 |       3.28 |     3.28 |
|        5000 |    7.2 ms |            690,519 |     5.47 |     7.07 |     7.23 |       7.24 |     7.24 |
|       10000 |   16.0 ms |            624,900 |    11.26 |    15.09 |    15.96 |      16.00 |    16.00 |
|       25000 |   39.3 ms |            636,070 |    24.70 |    36.97 |    39.22 |      39.29 |    39.30 |
|       50000 |   87.4 ms |            571,879 |    51.80 |    81.86 |    87.27 |      87.41 |    87.43 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    2.9 ms |            347,295 |     2.59 |     2.82 |     2.87 |       2.88 |     2.88 |
|        5000 |   11.4 ms |            439,134 |     8.28 |    11.04 |    11.36 |      11.38 |    11.38 |
|       10000 |   21.1 ms |            474,643 |    13.12 |    19.84 |    20.96 |      21.06 |    21.07 |
|       25000 |   61.0 ms |            410,135 |    33.66 |    57.38 |    60.73 |      60.93 |    60.95 |
|       50000 |  134.1 ms |            372,936 |    76.04 |   125.99 |   133.34 |     134.02 |   134.07 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   22.6 ms |             44,296 |    11.64 |    20.38 |    22.40 |      22.57 |    22.57 |
|        5000 |   97.7 ms |             51,168 |    49.44 |    88.00 |    96.76 |      97.64 |    97.71 |
|       10000 |  212.5 ms |             47,052 |   107.09 |   191.76 |   210.61 |     212.35 |   212.52 |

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
  • Raw Worker IPC Round-Trip      : 0.0167 ms/op
  • End-to-End Runtime Task Cost    : 0.0175 ms/op
  • Scheduler + Graph Overhead     : 0.0008 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,789 |       0.62 |       0.78 |       0.78 |       0.78 |
|         100 |     0.4 ms |              230,821 |       0.28 |       0.31 |       0.43 |       0.43 |
|         500 |     0.9 ms |              552,235 |       0.82 |       0.90 |       0.90 |       0.90 |
|        1000 |     2.2 ms |              463,622 |       1.99 |       2.14 |       2.15 |       2.16 |
|        5000 |     9.9 ms |              506,716 |       7.82 |       9.79 |       9.85 |       9.87 |
|       10000 |    13.2 ms |              756,016 |       9.04 |      13.07 |      13.20 |      13.23 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.09 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 73.90 MB
  • V8/JSC Heap Used             : 1.08 MB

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
  warmup 1+1: 501,310 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  warmup 1+2: 614,910 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  warmup 2+1: 610,098 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  warmup 2+2: 601,205 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 1 1+2: 812,833 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 1 2+1: 683,363 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 1 2+2: 580,153 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 1 1+1: 593,820 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 2 2+1: 863,223 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 2 2+2: 562,423 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 2 1+1: 859,516 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 2 1+2: 778,178 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 3 2+2: 850,437 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 3 1+1: 925,010 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 3 1+2: 755,456 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 3 2+1: 763,012 ops/s
| 1 CPU + 1 IO  |       2 |   11.6 ms |            859,516 |     7.31 |    11.48 |    11.60 |    11.63 |
| 1 CPU + 2 IO  |       3 |   12.9 ms |            778,178 |     7.52 |    12.16 |    12.70 |    12.85 |
| 2 CPU + 1 IO  |       3 |   13.1 ms |            763,012 |     7.01 |    12.83 |    13.07 |    13.10 |
| 2 CPU + 2 IO  |       4 |   17.2 ms |            580,153 |     7.32 |    16.38 |    17.01 |    17.23 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 3 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 36.9 ms
  • Peak Throughput Rate       : 676,593 ops/sec
  • Latency Distribution       : p50: 22.78ms | p90: 36.11ms | p99: 36.87ms | p99.9: 36.93ms | Max: 36.94ms
  • Memory (RSS)               : Baseline: 75.2 MB | Peak: 101.0 MB | Cooldown: 79.3 MB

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
|        1000 |    3.3 ms |            304,472 |     3.08 |     3.24 |     3.28 |       3.28 |     3.28 |
|        5000 |    7.2 ms |            690,519 |     5.47 |     7.07 |     7.23 |       7.24 |     7.24 |
|       10000 |   16.0 ms |            624,900 |    11.26 |    15.09 |    15.96 |      16.00 |    16.00 |
|       25000 |   39.3 ms |            636,070 |    24.70 |    36.97 |    39.22 |      39.29 |    39.30 |
|       50000 |   87.4 ms |            571,879 |    51.80 |    81.86 |    87.27 |      87.41 |    87.43 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    2.9 ms |            347,295 |     2.59 |     2.82 |     2.87 |       2.88 |     2.88 |
|        5000 |   11.4 ms |            439,134 |     8.28 |    11.04 |    11.36 |      11.38 |    11.38 |
|       10000 |   21.1 ms |            474,643 |    13.12 |    19.84 |    20.96 |      21.06 |    21.07 |
|       25000 |   61.0 ms |            410,135 |    33.66 |    57.38 |    60.73 |      60.93 |    60.95 |
|       50000 |  134.1 ms |            372,936 |    76.04 |   125.99 |   133.34 |     134.02 |   134.07 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   22.6 ms |             44,296 |    11.64 |    20.38 |    22.40 |      22.57 |    22.57 |
|        5000 |   97.7 ms |             51,168 |    49.44 |    88.00 |    96.76 |      97.64 |    97.71 |
|       10000 |  212.5 ms |             47,052 |   107.09 |   191.76 |   210.61 |     212.35 |   212.52 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 91.1 MB
  • Settled Cooldown RSS   : 63.9 MB (Clean GC release)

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
| Yatta     |      56,125 |     1.00x |    97% | 1.51ms | 3.13ms | 3.34ms |
| Yatta Native |      76,102 |     1.36x |     3% | 1.30ms | 1.57ms | 1.98ms |
| Yatta Native Fast |      54,489 |     0.97x |     5% | 1.64ms | 3.09ms | 3.15ms |
| Yatta Native Auto |      55,607 |     0.99x |     2% | 1.57ms | 3.13ms | 3.19ms |
| Raw Bun   |      55,498 |     0.99x |     3% | 1.51ms | 3.09ms | 3.55ms |
| Hono      |      56,652 |     1.01x |     4% | 1.49ms | 3.08ms | 3.21ms |
| Elysia    |      55,543 |     0.99x |     4% | 1.54ms | 3.15ms | 3.22ms |
| Express   |      63,925 |     1.14x |    14% | 1.38ms | 2.60ms | 4.30ms |
| Fastify   |      74,324 |     1.32x |    12% | 1.21ms | 2.55ms | 3.11ms |
| Koa       |      65,911 |     1.17x |    29% | 1.51ms | 2.35ms | 3.14ms |

  Yatta vs Raw Bun gap (1%) is inside run-to-run spread (Yatta 97%, Raw 3%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 97%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
