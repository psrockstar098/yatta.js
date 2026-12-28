# Yatta Benchmarks

> Last run: `2026-12-28T16:29:08Z` · commit [`cbdf54a`](https://github.com/psrockstar098/yatta.js/commit/cbdf54ac56fe3119e1ec2ec5ac19002d49ce92d7) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 58.5 ms
  • End-to-End Runtime Task Cost    : 0.0279 ms/op
  • Peak RSS Memory        : 142.2 MB
  • RSS Heap Memory             : 65.42 MB
  • Raw Worker IPC Round-Trip      : 0.0156 ms/op
  • Scheduler + Graph Overhead     : 0.0123 ms/op
  • Settled Cooldown RSS   : 58.6 MB (Clean GC release)
  • V8/JSC Heap Used             : 8.93 MB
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
| Yatta     |      86,403 |     1.00x |    14% | 1.29ms | 1.98ms | 2.23ms |
| Raw Bun   |     105,364 |     1.22x |    25% | 1.05ms | 1.54ms | 2.01ms |
| Hono      |      92,144 |     1.07x |    25% | 1.23ms | 1.51ms | 2.20ms |
| Elysia    |     102,643 |     1.19x |     6% | 1.09ms | 1.59ms | 1.97ms |
| Express   |      46,412 |     0.54x |     7% | 2.28ms | 3.71ms | 5.02ms |
| Fastify   |      61,735 |     0.71x |     5% | 1.77ms | 2.81ms | 3.30ms |
| Koa       |      46,650 |     0.54x |     6% | 2.18ms | 3.71ms | 4.45ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               15,797 |       0.33 |       0.35 |       0.35 |       0.35 |
|         100 |     0.4 ms |              224,499 |       0.19 |       0.35 |       0.38 |       0.38 |
|         500 |     1.5 ms |              339,701 |       0.67 |       1.12 |       1.19 |       1.22 |
|        1000 |     2.4 ms |              416,266 |       1.27 |       1.78 |       1.88 |       1.94 |
|        5000 |    15.9 ms |              313,948 |       9.50 |      11.19 |      11.29 |      11.31 |
|       10000 |    30.5 ms |              327,677 |      13.56 |      22.90 |      23.21 |      23.25 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   10.4 ms |             96,007 |     4.33 |     5.39 |     5.58 |       7.14 |     7.14 |
|        5000 |   18.5 ms |            270,580 |     8.73 |     9.69 |    11.14 |      11.15 |    11.15 |
|       10000 |   33.8 ms |            295,707 |    16.80 |    21.33 |    21.65 |      21.78 |    21.78 |
|       25000 |   50.8 ms |            492,148 |    25.36 |    27.59 |    28.99 |      29.23 |    29.25 |
|       50000 |   85.4 ms |            585,228 |    43.05 |    51.21 |    57.85 |      57.89 |    57.89 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.5 ms |            132,871 |     2.99 |     5.69 |     6.19 |       6.23 |     6.23 |
|        5000 |   18.3 ms |            273,529 |     8.80 |    13.23 |    13.65 |      13.65 |    13.66 |
|       10000 |   37.1 ms |            269,723 |    18.87 |    29.21 |    30.03 |      30.04 |    30.04 |
|       25000 |   95.6 ms |            261,383 |    45.36 |    73.23 |    76.93 |      77.03 |    77.04 |
|       50000 |  179.5 ms |            278,512 |    89.30 |   145.59 |   156.01 |     156.45 |   156.45 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   20.5 ms |             48,827 |    10.64 |    17.07 |    19.29 |      19.66 |    19.66 |
|        5000 |   79.6 ms |             62,779 |    40.68 |    69.22 |    76.27 |      77.16 |    77.27 |
|       10000 |  188.0 ms |             53,200 |    93.91 |   162.76 |   181.61 |     184.25 |   184.49 |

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
  • Raw Worker IPC Round-Trip      : 0.0156 ms/op
  • End-to-End Runtime Task Cost    : 0.0279 ms/op
  • Scheduler + Graph Overhead     : 0.0123 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               15,797 |       0.33 |       0.35 |       0.35 |       0.35 |
|         100 |     0.4 ms |              224,499 |       0.19 |       0.35 |       0.38 |       0.38 |
|         500 |     1.5 ms |              339,701 |       0.67 |       1.12 |       1.19 |       1.22 |
|        1000 |     2.4 ms |              416,266 |       1.27 |       1.78 |       1.88 |       1.94 |
|        5000 |    15.9 ms |              313,948 |       9.50 |      11.19 |      11.29 |      11.31 |
|       10000 |    30.5 ms |              327,677 |      13.56 |      22.90 |      23.21 |      23.25 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 65.42 MB
  • V8/JSC Heap Used             : 8.93 MB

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
| 1 CPU + 1 IO  |       2 |   49.7 ms |            201,351 |    24.88 |    37.19 |    39.65 |    39.70 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   35.7 ms |            280,409 |    17.99 |    24.88 |    25.37 |    25.41 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   35.6 ms |            280,984 |    14.50 |    27.01 |    27.04 |    27.14 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   22.1 ms |            452,606 |    11.48 |    15.77 |    15.97 |    16.02 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 58.5 ms
  • Peak Throughput Rate       : 427,271 ops/sec
  • Latency Distribution       : p50: 28.98ms | p90: 41.99ms | p99: 42.96ms | p99.9: 42.98ms | Max: 42.98ms
  • Memory (RSS)               : Baseline: 95.5 MB | Peak: 113.3 MB | Cooldown: 84.5 MB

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
|        1000 |   10.4 ms |             96,007 |     4.33 |     5.39 |     5.58 |       7.14 |     7.14 |
|        5000 |   18.5 ms |            270,580 |     8.73 |     9.69 |    11.14 |      11.15 |    11.15 |
|       10000 |   33.8 ms |            295,707 |    16.80 |    21.33 |    21.65 |      21.78 |    21.78 |
|       25000 |   50.8 ms |            492,148 |    25.36 |    27.59 |    28.99 |      29.23 |    29.25 |
|       50000 |   85.4 ms |            585,228 |    43.05 |    51.21 |    57.85 |      57.89 |    57.89 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.5 ms |            132,871 |     2.99 |     5.69 |     6.19 |       6.23 |     6.23 |
|        5000 |   18.3 ms |            273,529 |     8.80 |    13.23 |    13.65 |      13.65 |    13.66 |
|       10000 |   37.1 ms |            269,723 |    18.87 |    29.21 |    30.03 |      30.04 |    30.04 |
|       25000 |   95.6 ms |            261,383 |    45.36 |    73.23 |    76.93 |      77.03 |    77.04 |
|       50000 |  179.5 ms |            278,512 |    89.30 |   145.59 |   156.01 |     156.45 |   156.45 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   20.5 ms |             48,827 |    10.64 |    17.07 |    19.29 |      19.66 |    19.66 |
|        5000 |   79.6 ms |             62,779 |    40.68 |    69.22 |    76.27 |      77.16 |    77.27 |
|       10000 |  188.0 ms |             53,200 |    93.91 |   162.76 |   181.61 |     184.25 |   184.49 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 142.2 MB
  • Settled Cooldown RSS   : 58.6 MB (Clean GC release)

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
| Yatta     |      86,403 |     1.00x |    14% | 1.29ms | 1.98ms | 2.23ms |
| Raw Bun   |     105,364 |     1.22x |    25% | 1.05ms | 1.54ms | 2.01ms |
| Hono      |      92,144 |     1.07x |    25% | 1.23ms | 1.51ms | 2.20ms |
| Elysia    |     102,643 |     1.19x |     6% | 1.09ms | 1.59ms | 1.97ms |
| Express   |      46,412 |     0.54x |     7% | 2.28ms | 3.71ms | 5.02ms |
| Fastify   |      61,735 |     0.71x |     5% | 1.77ms | 2.81ms | 3.30ms |
| Koa       |      46,650 |     0.54x |     6% | 2.18ms | 3.71ms | 4.45ms |

  Yatta vs Raw Bun gap (22%) is inside run-to-run spread (Yatta 14%, Raw 25%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 25%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
