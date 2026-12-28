# Yatta Benchmarks

> Last run: `2026-12-28T06:09:51Z` · commit [`5a80852`](https://github.com/psrockstar098/yatta.js/commit/5a80852d1d54b026a2193d590393ae8d04faa70b) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 70.6 ms
  • End-to-End Runtime Task Cost    : 0.0265 ms/op
  • Peak RSS Memory        : 180.5 MB
  • RSS Heap Memory             : 70.05 MB
  • Raw Worker IPC Round-Trip      : 0.0273 ms/op
  • Scheduler + Graph Overhead     : -0.0008 ms/op
  • Settled Cooldown RSS   : 59.6 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.56 MB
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
| Yatta     |      61,931 |     1.00x |     3% | 1.76ms | 2.30ms | 3.28ms |
| Raw Bun   |      47,394 |     0.77x |    14% | 1.89ms | 3.93ms | 4.43ms |
| Hono      |      60,714 |     0.98x |     6% | 1.71ms | 2.52ms | 3.90ms |
| Elysia    |      47,702 |     0.77x |    19% | 1.87ms | 3.93ms | 4.12ms |
| Express   |      39,423 |     0.64x |     5% | 2.65ms | 3.99ms | 5.66ms |
| Fastify   |      49,195 |     0.79x |    18% | 2.16ms | 3.21ms | 3.98ms |
| Koa       |      39,315 |     0.63x |    18% | 2.62ms | 4.30ms | 5.30ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,056 |       0.33 |       0.34 |       0.34 |       0.34 |
|         100 |     0.5 ms |              190,859 |       0.24 |       0.39 |       0.43 |       0.43 |
|         500 |     1.8 ms |              283,436 |       0.80 |       1.44 |       1.53 |       1.54 |
|        1000 |     2.9 ms |              343,100 |       1.41 |       2.31 |       2.53 |       2.57 |
|        5000 |    18.4 ms |              271,163 |      10.25 |      13.02 |      13.26 |      13.33 |
|       10000 |    33.2 ms |              300,982 |      16.04 |      24.88 |      24.97 |      25.02 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.7 ms |            103,400 |     4.67 |     6.25 |     8.39 |       8.74 |     8.74 |
|        5000 |   22.9 ms |            218,570 |     9.79 |    12.50 |    13.04 |      13.09 |    13.09 |
|       10000 |   38.7 ms |            258,623 |    17.62 |    24.30 |    28.07 |      28.30 |    28.33 |
|       25000 |   60.8 ms |            410,899 |    31.04 |    41.93 |    45.23 |      45.36 |    45.36 |
|       50000 |  150.3 ms |            332,697 |    75.22 |   113.33 |   119.07 |     119.27 |   119.30 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.8 ms |            128,566 |     2.70 |     3.78 |     4.33 |       4.44 |     4.44 |
|        5000 |   22.5 ms |            222,436 |    10.06 |    15.86 |    16.39 |      16.41 |    16.41 |
|       10000 |   47.6 ms |            210,122 |    25.13 |    38.60 |    39.54 |      39.57 |    39.57 |
|       25000 |  120.3 ms |            207,758 |    63.86 |   101.37 |   105.42 |     105.69 |   105.71 |
|       50000 |  225.8 ms |            221,444 |   112.77 |   183.20 |   192.83 |     193.34 |   193.39 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   19.5 ms |             51,240 |    10.16 |    16.50 |    18.29 |      18.59 |    18.59 |
|        5000 |   73.4 ms |             68,124 |    38.13 |    64.52 |    70.48 |      71.18 |    71.28 |
|       10000 |  168.9 ms |             59,222 |    83.29 |   146.39 |   162.32 |     164.77 |   165.01 |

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
  • Raw Worker IPC Round-Trip      : 0.0273 ms/op
  • End-to-End Runtime Task Cost    : 0.0265 ms/op
  • Scheduler + Graph Overhead     : -0.0008 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,056 |       0.33 |       0.34 |       0.34 |       0.34 |
|         100 |     0.5 ms |              190,859 |       0.24 |       0.39 |       0.43 |       0.43 |
|         500 |     1.8 ms |              283,436 |       0.80 |       1.44 |       1.53 |       1.54 |
|        1000 |     2.9 ms |              343,100 |       1.41 |       2.31 |       2.53 |       2.57 |
|        5000 |    18.4 ms |              271,163 |      10.25 |      13.02 |      13.26 |      13.33 |
|       10000 |    33.2 ms |              300,982 |      16.04 |      24.88 |      24.97 |      25.02 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 70.05 MB
  • V8/JSC Heap Used             : 13.56 MB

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
| 1 CPU + 1 IO  |       2 |   51.5 ms |            193,996 |    24.24 |    40.57 |    40.63 |    40.64 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   33.2 ms |            301,374 |    17.74 |    23.73 |    23.77 |    23.78 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   28.1 ms |            355,674 |    13.16 |    20.94 |    22.33 |    22.53 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   23.9 ms |            419,045 |    10.99 |    17.13 |    17.35 |    17.36 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 70.6 ms
  • Peak Throughput Rate       : 353,904 ops/sec
  • Latency Distribution       : p50: 34.90ms | p90: 56.20ms | p99: 56.43ms | p99.9: 56.62ms | Max: 56.64ms
  • Memory (RSS)               : Baseline: 95.6 MB | Peak: 109.3 MB | Cooldown: 81.8 MB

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
|        1000 |    9.7 ms |            103,400 |     4.67 |     6.25 |     8.39 |       8.74 |     8.74 |
|        5000 |   22.9 ms |            218,570 |     9.79 |    12.50 |    13.04 |      13.09 |    13.09 |
|       10000 |   38.7 ms |            258,623 |    17.62 |    24.30 |    28.07 |      28.30 |    28.33 |
|       25000 |   60.8 ms |            410,899 |    31.04 |    41.93 |    45.23 |      45.36 |    45.36 |
|       50000 |  150.3 ms |            332,697 |    75.22 |   113.33 |   119.07 |     119.27 |   119.30 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.8 ms |            128,566 |     2.70 |     3.78 |     4.33 |       4.44 |     4.44 |
|        5000 |   22.5 ms |            222,436 |    10.06 |    15.86 |    16.39 |      16.41 |    16.41 |
|       10000 |   47.6 ms |            210,122 |    25.13 |    38.60 |    39.54 |      39.57 |    39.57 |
|       25000 |  120.3 ms |            207,758 |    63.86 |   101.37 |   105.42 |     105.69 |   105.71 |
|       50000 |  225.8 ms |            221,444 |   112.77 |   183.20 |   192.83 |     193.34 |   193.39 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   19.5 ms |             51,240 |    10.16 |    16.50 |    18.29 |      18.59 |    18.59 |
|        5000 |   73.4 ms |             68,124 |    38.13 |    64.52 |    70.48 |      71.18 |    71.28 |
|       10000 |  168.9 ms |             59,222 |    83.29 |   146.39 |   162.32 |     164.77 |   165.01 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 180.5 MB
  • Settled Cooldown RSS   : 59.6 MB (Clean GC release)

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
| Yatta     |      61,931 |     1.00x |     3% | 1.76ms | 2.30ms | 3.28ms |
| Raw Bun   |      47,394 |     0.77x |    14% | 1.89ms | 3.93ms | 4.43ms |
| Hono      |      60,714 |     0.98x |     6% | 1.71ms | 2.52ms | 3.90ms |
| Elysia    |      47,702 |     0.77x |    19% | 1.87ms | 3.93ms | 4.12ms |
| Express   |      39,423 |     0.64x |     5% | 2.65ms | 3.99ms | 5.66ms |
| Fastify   |      49,195 |     0.79x |    18% | 2.16ms | 3.21ms | 3.98ms |
| Koa       |      39,315 |     0.63x |    18% | 2.62ms | 4.30ms | 5.30ms |

  Yatta dispatch adds about -5.0µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 19%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
