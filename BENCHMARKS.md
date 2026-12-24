# Yatta Benchmarks

> Last run: `2026-12-24T16:25:57Z` · commit [`4b2bc85`](https://github.com/psrockstar098/yatta.js/commit/4b2bc85b7b8b056e7b63585741bfa9161a67d676) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 43.8 ms
  • End-to-End Runtime Task Cost    : 0.0121 ms/op
  • Peak RSS Memory        : 190.1 MB
  • RSS Heap Memory             : 70.16 MB
  • Raw Worker IPC Round-Trip      : 0.0071 ms/op
  • Scheduler + Graph Overhead     : 0.0050 ms/op
  • Settled Cooldown RSS   : 136.7 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.64 MB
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
| Yatta     |     120,333 |     1.00x |     3% | 0.93ms | 1.27ms | 1.61ms |
| Raw Bun   |     140,365 |     1.17x |     6% | 0.79ms | 0.89ms | 1.43ms |
| Hono      |     123,975 |     1.03x |     3% | 0.90ms | 1.18ms | 1.51ms |
| Elysia    |     134,753 |     1.12x |     9% | 0.80ms | 1.16ms | 1.48ms |
| Express   |      69,188 |     0.57x |     7% | 1.54ms | 2.36ms | 2.77ms |
| Fastify   |      89,983 |     0.75x |    14% | 1.20ms | 1.91ms | 2.51ms |
| Koa       |      71,914 |     0.60x |     6% | 1.48ms | 2.28ms | 2.74ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               20,947 |       0.23 |       0.25 |       0.25 |       0.25 |
|         100 |     0.3 ms |              348,352 |       0.12 |       0.23 |       0.25 |       0.25 |
|         500 |     1.3 ms |              389,612 |       0.50 |       0.82 |       0.88 |       0.90 |
|        1000 |     1.7 ms |              596,980 |       0.81 |       1.33 |       1.42 |       1.44 |
|        5000 |    12.0 ms |              417,308 |       7.47 |       8.60 |       8.70 |       8.75 |
|       10000 |    20.5 ms |              487,982 |      11.45 |      15.35 |      15.54 |      15.62 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.3 ms |            232,796 |     1.85 |     2.62 |     3.23 |       3.31 |     3.31 |
|        5000 |   15.9 ms |            314,446 |     6.52 |     9.98 |    10.28 |      10.32 |    10.33 |
|       10000 |   23.8 ms |            419,538 |    11.09 |    16.55 |    17.29 |      17.32 |    17.33 |
|       25000 |   48.8 ms |            512,544 |    25.03 |    32.41 |    33.45 |      33.51 |    33.51 |
|       50000 |   69.7 ms |            716,955 |    37.90 |    46.81 |    49.49 |      49.68 |    49.72 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.1 ms |            197,244 |     2.09 |     2.65 |     3.36 |       3.39 |     3.39 |
|        5000 |   13.2 ms |            378,833 |     7.05 |    10.01 |    10.32 |      10.33 |    10.33 |
|       10000 |   32.6 ms |            306,886 |    17.30 |    25.75 |    26.27 |      26.33 |    26.33 |
|       25000 |   68.2 ms |            366,337 |    36.99 |    53.61 |    55.17 |      55.34 |    55.35 |
|       50000 |  128.6 ms |            388,774 |    69.47 |    98.07 |   104.31 |     104.39 |   104.40 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.9 ms |            100,605 |     5.59 |     8.08 |     8.91 |       9.03 |     9.03 |
|        5000 |   35.3 ms |            141,618 |    18.53 |    30.55 |    33.31 |      33.65 |    33.68 |
|       10000 |   75.4 ms |            132,664 |    34.28 |    63.47 |    71.90 |      72.66 |    72.73 |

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
  • End-to-End Runtime Task Cost    : 0.0121 ms/op
  • Scheduler + Graph Overhead     : 0.0050 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               20,947 |       0.23 |       0.25 |       0.25 |       0.25 |
|         100 |     0.3 ms |              348,352 |       0.12 |       0.23 |       0.25 |       0.25 |
|         500 |     1.3 ms |              389,612 |       0.50 |       0.82 |       0.88 |       0.90 |
|        1000 |     1.7 ms |              596,980 |       0.81 |       1.33 |       1.42 |       1.44 |
|        5000 |    12.0 ms |              417,308 |       7.47 |       8.60 |       8.70 |       8.75 |
|       10000 |    20.5 ms |              487,982 |      11.45 |      15.35 |      15.54 |      15.62 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.11 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 70.16 MB
  • V8/JSC Heap Used             : 13.64 MB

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
| 1 CPU + 1 IO  |       2 |   32.4 ms |            308,266 |    17.23 |    21.45 |    21.54 |    21.63 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   20.2 ms |            494,476 |    10.22 |    13.84 |    14.13 |    14.15 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   20.5 ms |            488,514 |     8.51 |    14.48 |    15.08 |    15.21 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   16.5 ms |            604,690 |     8.84 |    11.32 |    11.50 |    11.55 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 43.8 ms
  • Peak Throughput Rate       : 571,205 ops/sec
  • Latency Distribution       : p50: 21.48ms | p90: 31.10ms | p99: 31.51ms | p99.9: 31.61ms | Max: 31.62ms
  • Memory (RSS)               : Baseline: 96.9 MB | Peak: 110.1 MB | Cooldown: 82.6 MB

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
|        1000 |    4.3 ms |            232,796 |     1.85 |     2.62 |     3.23 |       3.31 |     3.31 |
|        5000 |   15.9 ms |            314,446 |     6.52 |     9.98 |    10.28 |      10.32 |    10.33 |
|       10000 |   23.8 ms |            419,538 |    11.09 |    16.55 |    17.29 |      17.32 |    17.33 |
|       25000 |   48.8 ms |            512,544 |    25.03 |    32.41 |    33.45 |      33.51 |    33.51 |
|       50000 |   69.7 ms |            716,955 |    37.90 |    46.81 |    49.49 |      49.68 |    49.72 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.1 ms |            197,244 |     2.09 |     2.65 |     3.36 |       3.39 |     3.39 |
|        5000 |   13.2 ms |            378,833 |     7.05 |    10.01 |    10.32 |      10.33 |    10.33 |
|       10000 |   32.6 ms |            306,886 |    17.30 |    25.75 |    26.27 |      26.33 |    26.33 |
|       25000 |   68.2 ms |            366,337 |    36.99 |    53.61 |    55.17 |      55.34 |    55.35 |
|       50000 |  128.6 ms |            388,774 |    69.47 |    98.07 |   104.31 |     104.39 |   104.40 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    9.9 ms |            100,605 |     5.59 |     8.08 |     8.91 |       9.03 |     9.03 |
|        5000 |   35.3 ms |            141,618 |    18.53 |    30.55 |    33.31 |      33.65 |    33.68 |
|       10000 |   75.4 ms |            132,664 |    34.28 |    63.47 |    71.90 |      72.66 |    72.73 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 190.1 MB
  • Settled Cooldown RSS   : 136.7 MB (Clean GC release)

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
| Yatta     |     120,333 |     1.00x |     3% | 0.93ms | 1.27ms | 1.61ms |
| Raw Bun   |     140,365 |     1.17x |     6% | 0.79ms | 0.89ms | 1.43ms |
| Hono      |     123,975 |     1.03x |     3% | 0.90ms | 1.18ms | 1.51ms |
| Elysia    |     134,753 |     1.12x |     9% | 0.80ms | 1.16ms | 1.48ms |
| Express   |      69,188 |     0.57x |     7% | 1.54ms | 2.36ms | 2.77ms |
| Fastify   |      89,983 |     0.75x |    14% | 1.20ms | 1.91ms | 2.51ms |
| Koa       |      71,914 |     0.60x |     6% | 1.48ms | 2.28ms | 2.74ms |

  Yatta dispatch adds about 1.2µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
