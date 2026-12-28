# Yatta Benchmarks

> Last run: `2026-12-28T17:51:48Z` · commit [`2333bfb`](https://github.com/psrockstar098/yatta.js/commit/2333bfb4e0b41ce59e01cf994789d32769a13ceb) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 48.3 ms
  • End-to-End Runtime Task Cost    : 0.0104 ms/op
  • Peak RSS Memory        : 167.3 MB
  • RSS Heap Memory             : 67.38 MB
  • Raw Worker IPC Round-Trip      : 0.0122 ms/op
  • Scheduler + Graph Overhead     : -0.0018 ms/op
  • Settled Cooldown RSS   : 120.6 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.40 MB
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
| Yatta     |     120,390 |     1.00x |     3% | 0.92ms | 1.30ms | 1.53ms |
| Raw Bun   |     139,356 |     1.16x |    23% | 0.78ms | 1.09ms | 1.41ms |
| Hono      |     123,130 |     1.02x |    28% | 0.88ms | 1.24ms | 1.54ms |
| Elysia    |     136,896 |     1.14x |    23% | 0.80ms | 1.01ms | 1.52ms |
| Express   |      67,878 |     0.56x |     3% | 1.54ms | 2.43ms | 3.49ms |
| Fastify   |      88,776 |     0.74x |     3% | 1.19ms | 1.88ms | 2.58ms |
| Koa       |      71,466 |     0.59x |     6% | 1.48ms | 2.30ms | 3.21ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               19,242 |       0.26 |       0.28 |       0.28 |       0.28 |
|         100 |     0.5 ms |              205,831 |       0.20 |       0.27 |       0.28 |       0.28 |
|         500 |     1.1 ms |              447,702 |       0.55 |       0.86 |       0.90 |       0.94 |
|        1000 |     2.1 ms |              476,995 |       1.06 |       1.62 |       1.71 |       1.74 |
|        5000 |    10.8 ms |              461,764 |       6.19 |       7.63 |       7.70 |       7.71 |
|       10000 |    19.6 ms |              508,952 |       9.83 |      12.82 |      13.88 |      13.94 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.1 ms |            194,791 |     2.88 |     3.50 |     4.07 |       4.30 |     4.30 |
|        5000 |   13.2 ms |            378,995 |     6.75 |     8.20 |     8.51 |       8.54 |     8.54 |
|       10000 |   25.2 ms |            396,782 |    13.34 |    17.62 |    17.74 |      17.86 |    17.86 |
|       25000 |   44.8 ms |            558,254 |    22.52 |    30.85 |    31.87 |      31.88 |    31.88 |
|       50000 |   69.9 ms |            715,796 |    33.84 |    49.86 |    51.92 |      52.09 |    52.11 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.7 ms |            267,881 |     1.94 |     2.70 |     3.08 |       3.13 |     3.13 |
|        5000 |   14.2 ms |            351,747 |     7.63 |     8.62 |     9.38 |       9.40 |     9.40 |
|       10000 |   24.9 ms |            402,386 |    11.96 |    19.63 |    20.08 |      20.14 |    20.15 |
|       25000 |   67.1 ms |            372,538 |    29.69 |    52.23 |    55.28 |      55.48 |    55.53 |
|       50000 |  136.3 ms |            366,835 |    63.75 |   104.16 |   113.01 |     113.11 |   113.12 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.6 ms |            103,826 |     4.99 |     7.77 |     8.79 |       8.95 |     8.95 |
|        5000 |   38.7 ms |            129,319 |    21.20 |    31.88 |    35.07 |      36.47 |    36.55 |
|       10000 |   73.0 ms |            136,920 |    33.16 |    60.16 |    68.93 |      69.88 |    69.97 |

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
  • Raw Worker IPC Round-Trip      : 0.0122 ms/op
  • End-to-End Runtime Task Cost    : 0.0104 ms/op
  • Scheduler + Graph Overhead     : -0.0018 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               19,242 |       0.26 |       0.28 |       0.28 |       0.28 |
|         100 |     0.5 ms |              205,831 |       0.20 |       0.27 |       0.28 |       0.28 |
|         500 |     1.1 ms |              447,702 |       0.55 |       0.86 |       0.90 |       0.94 |
|        1000 |     2.1 ms |              476,995 |       1.06 |       1.62 |       1.71 |       1.74 |
|        5000 |    10.8 ms |              461,764 |       6.19 |       7.63 |       7.70 |       7.71 |
|       10000 |    19.6 ms |              508,952 |       9.83 |      12.82 |      13.88 |      13.94 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 67.38 MB
  • V8/JSC Heap Used             : 13.40 MB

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
| 1 CPU + 1 IO  |       2 |   31.2 ms |            320,968 |    14.09 |    21.00 |    21.54 |    21.69 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   21.8 ms |            458,837 |    13.23 |    16.56 |    16.75 |    16.80 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   21.0 ms |            475,541 |    10.62 |    15.65 |    16.10 |    16.23 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   15.7 ms |            637,599 |     7.13 |     9.06 |     9.70 |     9.73 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 48.3 ms
  • Peak Throughput Rate       : 518,018 ops/sec
  • Latency Distribution       : p50: 19.71ms | p90: 36.96ms | p99: 37.78ms | p99.9: 37.80ms | Max: 37.81ms
  • Memory (RSS)               : Baseline: 96.1 MB | Peak: 109.1 MB | Cooldown: 60.6 MB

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
|        1000 |    5.1 ms |            194,791 |     2.88 |     3.50 |     4.07 |       4.30 |     4.30 |
|        5000 |   13.2 ms |            378,995 |     6.75 |     8.20 |     8.51 |       8.54 |     8.54 |
|       10000 |   25.2 ms |            396,782 |    13.34 |    17.62 |    17.74 |      17.86 |    17.86 |
|       25000 |   44.8 ms |            558,254 |    22.52 |    30.85 |    31.87 |      31.88 |    31.88 |
|       50000 |   69.9 ms |            715,796 |    33.84 |    49.86 |    51.92 |      52.09 |    52.11 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    3.7 ms |            267,881 |     1.94 |     2.70 |     3.08 |       3.13 |     3.13 |
|        5000 |   14.2 ms |            351,747 |     7.63 |     8.62 |     9.38 |       9.40 |     9.40 |
|       10000 |   24.9 ms |            402,386 |    11.96 |    19.63 |    20.08 |      20.14 |    20.15 |
|       25000 |   67.1 ms |            372,538 |    29.69 |    52.23 |    55.28 |      55.48 |    55.53 |
|       50000 |  136.3 ms |            366,835 |    63.75 |   104.16 |   113.01 |     113.11 |   113.12 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.6 ms |            103,826 |     4.99 |     7.77 |     8.79 |       8.95 |     8.95 |
|        5000 |   38.7 ms |            129,319 |    21.20 |    31.88 |    35.07 |      36.47 |    36.55 |
|       10000 |   73.0 ms |            136,920 |    33.16 |    60.16 |    68.93 |      69.88 |    69.97 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 167.3 MB
  • Settled Cooldown RSS   : 120.6 MB (Clean GC release)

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
| Yatta     |     120,390 |     1.00x |     3% | 0.92ms | 1.30ms | 1.53ms |
| Raw Bun   |     139,356 |     1.16x |    23% | 0.78ms | 1.09ms | 1.41ms |
| Hono      |     123,130 |     1.02x |    28% | 0.88ms | 1.24ms | 1.54ms |
| Elysia    |     136,896 |     1.14x |    23% | 0.80ms | 1.01ms | 1.52ms |
| Express   |      67,878 |     0.56x |     3% | 1.54ms | 2.43ms | 3.49ms |
| Fastify   |      88,776 |     0.74x |     3% | 1.19ms | 1.88ms | 2.58ms |
| Koa       |      71,466 |     0.59x |     6% | 1.48ms | 2.30ms | 3.21ms |

  Yatta vs Raw Bun gap (16%) is inside run-to-run spread (Yatta 3%, Raw 23%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 28%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
