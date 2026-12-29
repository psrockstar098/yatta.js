# Yatta Benchmarks

> Last run: `2026-12-29T16:13:55Z` · commit [`f46eb38`](https://github.com/psrockstar098/yatta.js/commit/f46eb38296af051870864b78c094c6eb90b23eb8) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 47.3 ms
  • End-to-End Runtime Task Cost    : 0.0182 ms/op
  • Peak RSS Memory        : 95.5 MB
  • RSS Heap Memory             : 74.68 MB
  • Raw Worker IPC Round-Trip      : 0.0182 ms/op
  • Scheduler + Graph Overhead     : 0.0000 ms/op (noise floor — at/below raw IPC)
  • Settled Cooldown RSS   : 64.0 MB (Clean GC release)
  • V8/JSC Heap Used             : 4.48 MB
  • Worker Fleet Event Loop Lag : 10.16 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      86,357 |     1.00x |    28% | 1.20ms | 1.75ms | 2.47ms |
| Yatta Native |      25,878 |     0.30x |     4% | 4.08ms | 4.96ms | 7.43ms |
| Yatta Native Fast |      39,758 |     0.46x |     1% | 2.30ms | 2.92ms | 6.43ms |
| Raw Bun   |      71,358 |     0.83x |    23% | 1.30ms | 2.76ms | 2.88ms |
| Hono      |      87,911 |     1.02x |     6% | 1.23ms | 1.58ms | 1.93ms |
| Elysia    |      85,652 |     0.99x |    13% | 1.14ms | 1.99ms | 2.78ms |
| Express   |      50,756 |     0.59x |     3% | 1.97ms | 3.10ms | 4.16ms |
| Fastify   |      66,004 |     0.76x |    10% | 1.53ms | 2.44ms | 3.15ms |
| Koa       |      54,467 |     0.63x |     8% | 1.84ms | 2.82ms | 3.51ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     1.0 ms |               10,312 |       0.72 |       0.97 |       0.97 |       0.97 |
|         100 |     1.1 ms |               94,470 |       0.86 |       1.03 |       1.05 |       1.05 |
|         500 |     1.8 ms |              283,611 |       1.59 |       1.74 |       1.76 |       1.76 |
|        1000 |     1.7 ms |              573,250 |       1.40 |       1.57 |       1.72 |       1.74 |
|        5000 |    17.2 ms |              291,150 |      12.70 |      17.08 |      17.15 |      17.17 |
|       10000 |    26.7 ms |              375,003 |      19.91 |      25.98 |      26.63 |      26.66 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    2.4 ms |            421,371 |     1.79 |     2.34 |     2.37 |       2.37 |     2.37 |
|        5000 |   11.4 ms |            436,820 |     8.51 |    11.25 |    11.42 |      11.44 |    11.44 |
|       10000 |   21.1 ms |            473,151 |    14.57 |    20.78 |    21.10 |      21.13 |    21.13 |
|       25000 |   56.2 ms |            444,807 |    38.17 |    53.10 |    56.12 |      56.19 |    56.20 |
|       50000 |  126.4 ms |            395,595 |    72.40 |   118.74 |   126.17 |     126.37 |   126.38 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    2.6 ms |            387,744 |     2.21 |     2.50 |     2.57 |       2.58 |     2.58 |
|        5000 |   13.1 ms |            381,568 |     9.06 |    12.70 |    13.07 |      13.10 |    13.10 |
|       10000 |   32.8 ms |            304,425 |    19.45 |    31.96 |    32.77 |      32.84 |    32.84 |
|       25000 |   78.1 ms |            319,941 |    44.76 |    74.16 |    77.90 |      78.12 |    78.13 |
|       50000 |  148.3 ms |            337,176 |    86.04 |   139.02 |   147.96 |     148.25 |   148.28 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   21.5 ms |             46,515 |    11.33 |    19.52 |    21.32 |      21.49 |    21.49 |
|        5000 |   98.0 ms |             51,040 |    49.51 |    87.76 |    97.01 |      97.88 |    97.95 |
|       10000 |  205.2 ms |             48,730 |   101.24 |   184.37 |   203.26 |     205.01 |   205.19 |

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
  • End-to-End Runtime Task Cost    : 0.0182 ms/op
  • Scheduler + Graph Overhead     : 0.0000 ms/op (noise floor — at/below raw IPC)

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     1.0 ms |               10,312 |       0.72 |       0.97 |       0.97 |       0.97 |
|         100 |     1.1 ms |               94,470 |       0.86 |       1.03 |       1.05 |       1.05 |
|         500 |     1.8 ms |              283,611 |       1.59 |       1.74 |       1.76 |       1.76 |
|        1000 |     1.7 ms |              573,250 |       1.40 |       1.57 |       1.72 |       1.74 |
|        5000 |    17.2 ms |              291,150 |      12.70 |      17.08 |      17.15 |      17.17 |
|       10000 |    26.7 ms |              375,003 |      19.91 |      25.98 |      26.63 |      26.66 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.16 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 74.68 MB
  • V8/JSC Heap Used             : 4.48 MB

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
  warmup 1+1: 375,663 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  warmup 1+2: 567,816 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  warmup 2+1: 684,570 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  warmup 2+2: 669,470 ops/s (discarded)
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 1 1+2: 759,857 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 1 2+1: 832,509 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 1 2+2: 648,104 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 1 1+1: 673,768 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 2 2+1: 695,088 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 2 2+2: 531,267 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 2 1+1: 766,615 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 2 1+2: 652,577 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  round 3 2+2: 652,475 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 2
  round 3 1+1: 792,687 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
  round 3 1+2: 695,590 ops/s
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
  round 3 2+1: 638,501 ops/s
| 1 CPU + 1 IO  |       2 |   13.0 ms |            766,615 |     8.02 |    12.89 |    13.01 |    13.04 |
| 1 CPU + 2 IO  |       3 |   14.4 ms |            695,590 |     7.36 |    14.21 |    14.34 |    14.37 |
| 2 CPU + 1 IO  |       3 |   14.4 ms |            695,088 |     8.85 |    14.24 |    14.35 |    14.38 |
| 2 CPU + 2 IO  |       4 |   15.4 ms |            648,104 |     8.71 |    14.55 |    15.37 |    15.42 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 3 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 47.3 ms
  • Peak Throughput Rate       : 528,167 ops/sec
  • Latency Distribution       : p50: 27.19ms | p90: 46.53ms | p99: 47.25ms | p99.9: 47.32ms | Max: 47.32ms
  • Memory (RSS)               : Baseline: 75.4 MB | Peak: 101.8 MB | Cooldown: 68.6 MB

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
|        1000 |    2.4 ms |            421,371 |     1.79 |     2.34 |     2.37 |       2.37 |     2.37 |
|        5000 |   11.4 ms |            436,820 |     8.51 |    11.25 |    11.42 |      11.44 |    11.44 |
|       10000 |   21.1 ms |            473,151 |    14.57 |    20.78 |    21.10 |      21.13 |    21.13 |
|       25000 |   56.2 ms |            444,807 |    38.17 |    53.10 |    56.12 |      56.19 |    56.20 |
|       50000 |  126.4 ms |            395,595 |    72.40 |   118.74 |   126.17 |     126.37 |   126.38 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    2.6 ms |            387,744 |     2.21 |     2.50 |     2.57 |       2.58 |     2.58 |
|        5000 |   13.1 ms |            381,568 |     9.06 |    12.70 |    13.07 |      13.10 |    13.10 |
|       10000 |   32.8 ms |            304,425 |    19.45 |    31.96 |    32.77 |      32.84 |    32.84 |
|       25000 |   78.1 ms |            319,941 |    44.76 |    74.16 |    77.90 |      78.12 |    78.13 |
|       50000 |  148.3 ms |            337,176 |    86.04 |   139.02 |   147.96 |     148.25 |   148.28 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   21.5 ms |             46,515 |    11.33 |    19.52 |    21.32 |      21.49 |    21.49 |
|        5000 |   98.0 ms |             51,040 |    49.51 |    87.76 |    97.01 |      97.88 |    97.95 |
|       10000 |  205.2 ms |             48,730 |   101.24 |   184.37 |   203.26 |     205.01 |   205.19 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 95.5 MB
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
| Yatta     |      86,357 |     1.00x |    28% | 1.20ms | 1.75ms | 2.47ms |
| Yatta Native |      25,878 |     0.30x |     4% | 4.08ms | 4.96ms | 7.43ms |
| Yatta Native Fast |      39,758 |     0.46x |     1% | 2.30ms | 2.92ms | 6.43ms |
| Raw Bun   |      71,358 |     0.83x |    23% | 1.30ms | 2.76ms | 2.88ms |
| Hono      |      87,911 |     1.02x |     6% | 1.23ms | 1.58ms | 1.93ms |
| Elysia    |      85,652 |     0.99x |    13% | 1.14ms | 1.99ms | 2.78ms |
| Express   |      50,756 |     0.59x |     3% | 1.97ms | 3.10ms | 4.16ms |
| Fastify   |      66,004 |     0.76x |    10% | 1.53ms | 2.44ms | 3.15ms |
| Koa       |      54,467 |     0.63x |     8% | 1.84ms | 2.82ms | 3.51ms |

  Yatta vs Raw Bun gap (17%) is inside run-to-run spread (Yatta 28%, Raw 23%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 28%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
