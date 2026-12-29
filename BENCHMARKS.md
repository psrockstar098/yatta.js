# Yatta Benchmarks

> Last run: `2026-12-29T16:43:46Z` · commit [`de28398`](https://github.com/psrockstar098/yatta.js/commit/de28398deb863e4eb40c89cbb6886127fb94b1ba) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 68.4 ms
  • End-to-End Runtime Task Cost    : 0.0319 ms/op
  • Peak RSS Memory        : 80.7 MB
  • RSS Heap Memory             : 67.10 MB
  • Raw Worker IPC Round-Trip      : 0.0268 ms/op
  • Scheduler + Graph Overhead     : 0.0051 ms/op
  • Settled Cooldown RSS   : 68.9 MB (Clean GC release)
  • V8/JSC Heap Used             : 5.17 MB
  • Worker Fleet Event Loop Lag : 10.13 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      59,797 |     1.00x |    35% | 1.79ms | 2.41ms | 3.61ms |
| Yatta Native |      20,712 |     0.35x |     5% | 5.00ms | 6.02ms | 6.66ms |
| Yatta Native Fast |      37,591 |     0.63x |     1% | 2.40ms | 4.58ms | 4.79ms |
| Raw Bun   |      64,732 |     1.08x |    10% | 1.52ms | 2.63ms | 3.64ms |
| Hono      |      58,520 |     0.98x |     6% | 1.82ms | 2.51ms | 3.62ms |
| Elysia    |      67,221 |     1.12x |     7% | 1.60ms | 2.21ms | 3.12ms |
| Express   |      26,573 |     0.44x |     8% | 3.73ms | 6.89ms | 8.17ms |
| Fastify   |      37,944 |     0.63x |    10% | 2.58ms | 5.20ms | 6.01ms |
| Koa       |      28,106 |     0.47x |     9% | 3.51ms | 6.59ms | 7.66ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               13,615 |       0.69 |       0.73 |       0.73 |       0.73 |
|         100 |     0.8 ms |              132,030 |       0.50 |       0.74 |       0.75 |       0.75 |
|         500 |     1.8 ms |              279,278 |       1.51 |       1.76 |       1.78 |       1.79 |
|        1000 |     3.9 ms |              256,292 |       3.54 |       3.87 |       3.90 |       3.90 |
|        5000 |    24.3 ms |              205,767 |      18.07 |      22.84 |      24.10 |      24.30 |
|       10000 |    34.1 ms |              293,559 |      21.65 |      31.53 |      33.30 |      34.06 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.8 ms |            209,329 |     4.39 |     4.72 |     4.77 |       4.77 |     4.77 |
|        5000 |   14.3 ms |            350,496 |    10.33 |    13.36 |    14.09 |      14.25 |    14.26 |
|       10000 |   34.9 ms |            286,845 |    23.51 |    34.25 |    34.81 |      34.85 |    34.86 |
|       25000 |   72.4 ms |            345,303 |    45.89 |    68.41 |    72.27 |      72.38 |    72.40 |
|       50000 |  148.6 ms |            336,427 |    88.78 |   139.23 |   148.36 |     148.59 |   148.61 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.2 ms |            192,475 |     4.63 |     5.07 |     5.19 |       5.19 |     5.19 |
|        5000 |   19.3 ms |            258,413 |    14.15 |    18.82 |    19.30 |      19.34 |    19.35 |
|       10000 |   45.1 ms |            221,612 |    30.00 |    43.61 |    44.99 |      45.11 |    45.12 |
|       25000 |  112.6 ms |            221,949 |    66.25 |   106.17 |   112.39 |     112.61 |   112.63 |
|       50000 |  246.8 ms |            202,595 |   139.61 |   228.40 |   245.37 |     246.47 |   246.79 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   33.1 ms |             30,248 |    17.35 |    30.11 |    32.80 |      33.06 |    33.06 |
|        5000 |  178.3 ms |             28,049 |    88.24 |   157.21 |   176.72 |     178.14 |   178.25 |
|       10000 |  344.3 ms |             29,042 |   167.76 |   309.97 |   341.37 |     344.06 |   344.31 |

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
  • Raw Worker IPC Round-Trip      : 0.0268 ms/op
  • End-to-End Runtime Task Cost    : 0.0319 ms/op
  • Scheduler + Graph Overhead     : 0.0051 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               13,615 |       0.69 |       0.73 |       0.73 |       0.73 |
|         100 |     0.8 ms |              132,030 |       0.50 |       0.74 |       0.75 |       0.75 |
|         500 |     1.8 ms |              279,278 |       1.51 |       1.76 |       1.78 |       1.79 |
|        1000 |     3.9 ms |              256,292 |       3.54 |       3.87 |       3.90 |       3.90 |
|        5000 |    24.3 ms |              205,767 |      18.07 |      22.84 |      24.10 |      24.30 |
|       10000 |    34.1 ms |              293,559 |      21.65 |      31.53 |      33.30 |      34.06 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.13 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 67.10 MB
  • V8/JSC Heap Used             : 5.17 MB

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
  warmup 1+1: 281,626 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  warmup 1+2: 352,170 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  warmup 2+1: 497,134 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  warmup 2+2: 466,204 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 1 1+2: 357,229 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 1 2+1: 552,984 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 1 2+2: 442,288 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 1 1+1: 385,702 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 2 2+1: 529,946 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 2 2+2: 399,996 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 2 1+1: 510,461 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 2 1+2: 412,314 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 3 2+2: 413,044 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 3 1+1: 417,790 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 3 1+2: 415,494 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 3 2+1: 563,409 ops/s
| 1 CPU + 1 IO  |       2 |   23.9 ms |            417,790 |    11.56 |    23.29 |    23.75 |    23.93 |
| 1 CPU + 2 IO  |       3 |   24.3 ms |            412,314 |    14.12 |    23.99 |    24.20 |    24.25 |
| 2 CPU + 1 IO  |       3 |   18.1 ms |            552,984 |    11.36 |    17.83 |    18.03 |    18.08 |
| 2 CPU + 2 IO  |       4 |   24.2 ms |            413,044 |    13.18 |    23.92 |    24.16 |    24.21 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 3 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 68.4 ms
  • Peak Throughput Rate       : 365,423 ops/sec
  • Latency Distribution       : p50: 41.33ms | p90: 67.51ms | p99: 68.28ms | p99.9: 68.39ms | Max: 68.41ms
  • Memory (RSS)               : Baseline: 74.2 MB | Peak: 101.4 MB | Cooldown: 75.2 MB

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
|        1000 |    4.8 ms |            209,329 |     4.39 |     4.72 |     4.77 |       4.77 |     4.77 |
|        5000 |   14.3 ms |            350,496 |    10.33 |    13.36 |    14.09 |      14.25 |    14.26 |
|       10000 |   34.9 ms |            286,845 |    23.51 |    34.25 |    34.81 |      34.85 |    34.86 |
|       25000 |   72.4 ms |            345,303 |    45.89 |    68.41 |    72.27 |      72.38 |    72.40 |
|       50000 |  148.6 ms |            336,427 |    88.78 |   139.23 |   148.36 |     148.59 |   148.61 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.2 ms |            192,475 |     4.63 |     5.07 |     5.19 |       5.19 |     5.19 |
|        5000 |   19.3 ms |            258,413 |    14.15 |    18.82 |    19.30 |      19.34 |    19.35 |
|       10000 |   45.1 ms |            221,612 |    30.00 |    43.61 |    44.99 |      45.11 |    45.12 |
|       25000 |  112.6 ms |            221,949 |    66.25 |   106.17 |   112.39 |     112.61 |   112.63 |
|       50000 |  246.8 ms |            202,595 |   139.61 |   228.40 |   245.37 |     246.47 |   246.79 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   33.1 ms |             30,248 |    17.35 |    30.11 |    32.80 |      33.06 |    33.06 |
|        5000 |  178.3 ms |             28,049 |    88.24 |   157.21 |   176.72 |     178.14 |   178.25 |
|       10000 |  344.3 ms |             29,042 |   167.76 |   309.97 |   341.37 |     344.06 |   344.31 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 80.7 MB
  • Settled Cooldown RSS   : 68.9 MB (Clean GC release)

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
| Yatta     |      59,797 |     1.00x |    35% | 1.79ms | 2.41ms | 3.61ms |
| Yatta Native |      20,712 |     0.35x |     5% | 5.00ms | 6.02ms | 6.66ms |
| Yatta Native Fast |      37,591 |     0.63x |     1% | 2.40ms | 4.58ms | 4.79ms |
| Raw Bun   |      64,732 |     1.08x |    10% | 1.52ms | 2.63ms | 3.64ms |
| Hono      |      58,520 |     0.98x |     6% | 1.82ms | 2.51ms | 3.62ms |
| Elysia    |      67,221 |     1.12x |     7% | 1.60ms | 2.21ms | 3.12ms |
| Express   |      26,573 |     0.44x |     8% | 3.73ms | 6.89ms | 8.17ms |
| Fastify   |      37,944 |     0.63x |    10% | 2.58ms | 5.20ms | 6.01ms |
| Koa       |      28,106 |     0.47x |     9% | 3.51ms | 6.59ms | 7.66ms |

  Yatta vs Raw Bun gap (8%) is inside run-to-run spread (Yatta 35%, Raw 10%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 35%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
