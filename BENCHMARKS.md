# Yatta Benchmarks

> Last run: `2026-12-28T00:33:41Z` · commit [`e89a942`](https://github.com/psrockstar098/yatta.js/commit/e89a942f545e4ae131ae2a63580a49e40161f13f) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 45.4 ms
  • End-to-End Runtime Task Cost    : 0.0163 ms/op
  • Peak RSS Memory        : 157.9 MB
  • RSS Heap Memory             : 69.98 MB
  • Raw Worker IPC Round-Trip      : 0.0071 ms/op
  • Scheduler + Graph Overhead     : 0.0092 ms/op
  • Settled Cooldown RSS   : 114.4 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.66 MB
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
| Yatta     |     119,415 |     1.00x |     5% | 0.94ms | 1.17ms | 1.56ms |
| Raw Bun   |     137,004 |     1.15x |    16% | 0.80ms | 1.10ms | 1.47ms |
| Hono      |     124,966 |     1.05x |     4% | 0.88ms | 1.24ms | 1.51ms |
| Elysia    |     133,194 |     1.12x |     3% | 0.80ms | 1.17ms | 1.52ms |
| Express   |      66,164 |     0.55x |     5% | 1.57ms | 2.52ms | 3.44ms |
| Fastify   |      82,804 |     0.69x |    12% | 1.23ms | 2.02ms | 2.69ms |
| Koa       |      67,548 |     0.57x |     5% | 1.43ms | 2.62ms | 3.45ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               19,565 |       0.24 |       0.25 |       0.25 |       0.25 |
|         100 |     0.4 ms |              259,385 |       0.12 |       0.22 |       0.24 |       0.24 |
|         500 |     1.2 ms |              408,703 |       0.45 |       0.78 |       0.83 |       0.87 |
|        1000 |     1.9 ms |              529,554 |       0.96 |       1.55 |       1.57 |       1.58 |
|        5000 |    11.6 ms |              432,514 |       6.95 |       8.25 |       8.27 |       8.28 |
|       10000 |    19.7 ms |              507,918 |      10.03 |      14.27 |      14.50 |      14.55 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.7 ms |            213,630 |     1.81 |     2.87 |     3.72 |       3.82 |     3.82 |
|        5000 |   15.3 ms |            325,852 |     7.82 |     9.51 |     9.68 |      10.56 |    10.65 |
|       10000 |   27.3 ms |            366,602 |    14.58 |    17.91 |    18.99 |      19.12 |    19.13 |
|       25000 |   42.7 ms |            585,217 |    21.94 |    27.35 |    28.87 |      28.97 |    28.97 |
|       50000 |   75.5 ms |            662,584 |    39.80 |    52.19 |    55.70 |      55.75 |    55.75 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.9 ms |            202,678 |     2.23 |     2.57 |     2.93 |       2.96 |     2.96 |
|        5000 |   12.9 ms |            386,129 |     6.21 |     8.63 |     9.00 |       9.81 |     9.81 |
|       10000 |   28.1 ms |            356,000 |    15.00 |    22.33 |    23.58 |      23.58 |    23.58 |
|       25000 |   71.4 ms |            350,039 |    35.36 |    54.33 |    58.85 |      58.91 |    58.92 |
|       50000 |  142.8 ms |            350,149 |    70.92 |   114.76 |   123.92 |     123.95 |   123.96 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.9 ms |            100,692 |     5.74 |     8.58 |     9.14 |       9.25 |     9.25 |
|        5000 |   40.2 ms |            124,350 |    19.72 |    31.35 |    35.21 |      36.72 |    36.87 |
|       10000 |   77.5 ms |            128,949 |    35.02 |    64.19 |    73.99 |      74.57 |    74.65 |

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
  • Raw Worker IPC Round-Trip      : 0.0071 ms/op
  • End-to-End Runtime Task Cost    : 0.0163 ms/op
  • Scheduler + Graph Overhead     : 0.0092 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               19,565 |       0.24 |       0.25 |       0.25 |       0.25 |
|         100 |     0.4 ms |              259,385 |       0.12 |       0.22 |       0.24 |       0.24 |
|         500 |     1.2 ms |              408,703 |       0.45 |       0.78 |       0.83 |       0.87 |
|        1000 |     1.9 ms |              529,554 |       0.96 |       1.55 |       1.57 |       1.58 |
|        5000 |    11.6 ms |              432,514 |       6.95 |       8.25 |       8.27 |       8.28 |
|       10000 |    19.7 ms |              507,918 |      10.03 |      14.27 |      14.50 |      14.55 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.98 MB
  • V8/JSC Heap Used             : 13.66 MB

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
| 1 CPU + 1 IO  |       2 |   37.0 ms |            270,603 |    18.04 |    26.41 |    26.82 |    26.84 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   20.3 ms |            493,627 |    11.31 |    13.64 |    13.81 |    13.83 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   22.3 ms |            448,884 |    10.46 |    16.45 |    16.93 |    17.01 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   16.9 ms |            592,094 |     8.88 |    11.80 |    11.86 |    11.91 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 45.4 ms
  • Peak Throughput Rate       : 551,045 ops/sec
  • Latency Distribution       : p50: 21.14ms | p90: 31.31ms | p99: 32.63ms | p99.9: 32.73ms | Max: 32.74ms
  • Memory (RSS)               : Baseline: 96.6 MB | Peak: 108.9 MB | Cooldown: 82.2 MB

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
|        1000 |    4.7 ms |            213,630 |     1.81 |     2.87 |     3.72 |       3.82 |     3.82 |
|        5000 |   15.3 ms |            325,852 |     7.82 |     9.51 |     9.68 |      10.56 |    10.65 |
|       10000 |   27.3 ms |            366,602 |    14.58 |    17.91 |    18.99 |      19.12 |    19.13 |
|       25000 |   42.7 ms |            585,217 |    21.94 |    27.35 |    28.87 |      28.97 |    28.97 |
|       50000 |   75.5 ms |            662,584 |    39.80 |    52.19 |    55.70 |      55.75 |    55.75 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.9 ms |            202,678 |     2.23 |     2.57 |     2.93 |       2.96 |     2.96 |
|        5000 |   12.9 ms |            386,129 |     6.21 |     8.63 |     9.00 |       9.81 |     9.81 |
|       10000 |   28.1 ms |            356,000 |    15.00 |    22.33 |    23.58 |      23.58 |    23.58 |
|       25000 |   71.4 ms |            350,039 |    35.36 |    54.33 |    58.85 |      58.91 |    58.92 |
|       50000 |  142.8 ms |            350,149 |    70.92 |   114.76 |   123.92 |     123.95 |   123.96 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.9 ms |            100,692 |     5.74 |     8.58 |     9.14 |       9.25 |     9.25 |
|        5000 |   40.2 ms |            124,350 |    19.72 |    31.35 |    35.21 |      36.72 |    36.87 |
|       10000 |   77.5 ms |            128,949 |    35.02 |    64.19 |    73.99 |      74.57 |    74.65 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 157.9 MB
  • Settled Cooldown RSS   : 114.4 MB (Clean GC release)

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
| Yatta     |     119,415 |     1.00x |     5% | 0.94ms | 1.17ms | 1.56ms |
| Raw Bun   |     137,004 |     1.15x |    16% | 0.80ms | 1.10ms | 1.47ms |
| Hono      |     124,966 |     1.05x |     4% | 0.88ms | 1.24ms | 1.51ms |
| Elysia    |     133,194 |     1.12x |     3% | 0.80ms | 1.17ms | 1.52ms |
| Express   |      66,164 |     0.55x |     5% | 1.57ms | 2.52ms | 3.44ms |
| Fastify   |      82,804 |     0.69x |    12% | 1.23ms | 2.02ms | 2.69ms |
| Koa       |      67,548 |     0.57x |     5% | 1.43ms | 2.62ms | 3.45ms |

  Yatta vs Raw Bun gap (15%) is inside run-to-run spread (Yatta 5%, Raw 16%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 16%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
