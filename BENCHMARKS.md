# Yatta Benchmarks

> Last run: `2026-12-28T19:36:49Z` · commit [`6f20686`](https://github.com/psrockstar098/yatta.js/commit/6f206869195f4d79545db181a67328e41719f54a) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 76.5 ms
  • End-to-End Runtime Task Cost    : 0.0304 ms/op
  • Peak RSS Memory        : 109.2 MB
  • RSS Heap Memory             : 65.20 MB
  • Raw Worker IPC Round-Trip      : 0.0287 ms/op
  • Scheduler + Graph Overhead     : 0.0017 ms/op
  • Settled Cooldown RSS   : 66.4 MB (Clean GC release)
  • V8/JSC Heap Used             : 9.00 MB
  • Worker Fleet Event Loop Lag : 10.20 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      57,308 |     1.00x |     9% | 1.89ms | 2.46ms | 3.64ms |
| Raw Bun   |      69,760 |     1.22x |     3% | 1.55ms | 2.14ms | 2.75ms |
| Hono      |      58,724 |     1.02x |    33% | 1.84ms | 2.44ms | 3.55ms |
| Elysia    |      65,130 |     1.14x |    42% | 1.60ms | 2.53ms | 3.25ms |
| Express   |      27,621 |     0.48x |     9% | 3.65ms | 6.56ms | 9.08ms |
| Fastify   |      39,371 |     0.69x |     8% | 2.33ms | 4.88ms | 6.27ms |
| Koa       |      27,960 |     0.49x |    11% | 3.49ms | 6.59ms | 7.60ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,365 |       0.37 |       0.40 |       0.40 |       0.40 |
|         100 |     1.1 ms |               91,151 |       0.48 |       0.61 |       0.62 |       0.62 |
|         500 |     2.0 ms |              247,619 |       0.77 |       1.31 |       1.41 |       1.48 |
|        1000 |     3.3 ms |              306,573 |       1.66 |       2.52 |       2.59 |       2.63 |
|        5000 |    22.8 ms |              219,127 |      13.76 |      15.50 |      15.64 |      15.66 |
|       10000 |    46.6 ms |              214,672 |      23.17 |      34.64 |      35.83 |      35.92 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   10.7 ms |             93,880 |     4.59 |     7.07 |     9.40 |       9.54 |     9.54 |
|        5000 |   23.4 ms |            213,354 |    10.76 |    13.78 |    13.98 |      14.05 |    14.05 |
|       10000 |   43.9 ms |            227,570 |    21.14 |    31.42 |    32.49 |      33.50 |    33.51 |
|       25000 |   85.2 ms |            293,596 |    46.28 |    62.29 |    64.39 |      64.53 |    64.53 |
|       50000 |  163.2 ms |            306,397 |    78.13 |   128.71 |   138.56 |     138.87 |   139.11 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.6 ms |            131,906 |     3.47 |     4.31 |     4.97 |       5.08 |     5.08 |
|        5000 |   25.7 ms |            194,447 |    13.52 |    19.52 |    19.74 |      20.20 |    20.21 |
|       10000 |   51.1 ms |            195,785 |    25.53 |    39.97 |    41.00 |      41.09 |    41.10 |
|       25000 |  128.9 ms |            193,918 |    65.17 |   108.15 |   111.73 |     111.95 |   111.95 |
|       50000 |  224.1 ms |            223,158 |   100.26 |   177.60 |   193.42 |     193.96 |   193.99 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   23.4 ms |             42,779 |    13.03 |    20.64 |    22.38 |      22.65 |    22.65 |
|        5000 |   93.9 ms |             53,254 |    48.82 |    81.28 |    89.07 |      89.90 |    89.99 |
|       10000 |  197.3 ms |             50,692 |    97.68 |   170.04 |   190.75 |     193.81 |   194.04 |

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
  • Raw Worker IPC Round-Trip      : 0.0287 ms/op
  • End-to-End Runtime Task Cost    : 0.0304 ms/op
  • Scheduler + Graph Overhead     : 0.0017 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.8 ms |               12,365 |       0.37 |       0.40 |       0.40 |       0.40 |
|         100 |     1.1 ms |               91,151 |       0.48 |       0.61 |       0.62 |       0.62 |
|         500 |     2.0 ms |              247,619 |       0.77 |       1.31 |       1.41 |       1.48 |
|        1000 |     3.3 ms |              306,573 |       1.66 |       2.52 |       2.59 |       2.63 |
|        5000 |    22.8 ms |              219,127 |      13.76 |      15.50 |      15.64 |      15.66 |
|       10000 |    46.6 ms |              214,672 |      23.17 |      34.64 |      35.83 |      35.92 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.20 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 65.20 MB
  • V8/JSC Heap Used             : 9.00 MB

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
| 1 CPU + 1 IO  |       2 |   50.0 ms |            200,098 |    25.14 |    35.78 |    38.47 |    38.83 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   54.3 ms |            184,020 |    30.71 |    40.69 |    41.52 |    41.61 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   28.5 ms |            350,441 |    13.74 |    20.39 |    21.40 |    21.55 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   27.1 ms |            368,997 |    13.97 |    20.91 |    20.96 |    20.97 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 76.5 ms
  • Peak Throughput Rate       : 326,586 ops/sec
  • Latency Distribution       : p50: 39.03ms | p90: 59.66ms | p99: 59.85ms | p99.9: 59.88ms | Max: 59.89ms
  • Memory (RSS)               : Baseline: 91.6 MB | Peak: 110.0 MB | Cooldown: 82.7 MB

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
|        1000 |   10.7 ms |             93,880 |     4.59 |     7.07 |     9.40 |       9.54 |     9.54 |
|        5000 |   23.4 ms |            213,354 |    10.76 |    13.78 |    13.98 |      14.05 |    14.05 |
|       10000 |   43.9 ms |            227,570 |    21.14 |    31.42 |    32.49 |      33.50 |    33.51 |
|       25000 |   85.2 ms |            293,596 |    46.28 |    62.29 |    64.39 |      64.53 |    64.53 |
|       50000 |  163.2 ms |            306,397 |    78.13 |   128.71 |   138.56 |     138.87 |   139.11 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.6 ms |            131,906 |     3.47 |     4.31 |     4.97 |       5.08 |     5.08 |
|        5000 |   25.7 ms |            194,447 |    13.52 |    19.52 |    19.74 |      20.20 |    20.21 |
|       10000 |   51.1 ms |            195,785 |    25.53 |    39.97 |    41.00 |      41.09 |    41.10 |
|       25000 |  128.9 ms |            193,918 |    65.17 |   108.15 |   111.73 |     111.95 |   111.95 |
|       50000 |  224.1 ms |            223,158 |   100.26 |   177.60 |   193.42 |     193.96 |   193.99 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   23.4 ms |             42,779 |    13.03 |    20.64 |    22.38 |      22.65 |    22.65 |
|        5000 |   93.9 ms |             53,254 |    48.82 |    81.28 |    89.07 |      89.90 |    89.99 |
|       10000 |  197.3 ms |             50,692 |    97.68 |   170.04 |   190.75 |     193.81 |   194.04 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 109.2 MB
  • Settled Cooldown RSS   : 66.4 MB (Clean GC release)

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
| Yatta     |      57,308 |     1.00x |     9% | 1.89ms | 2.46ms | 3.64ms |
| Raw Bun   |      69,760 |     1.22x |     3% | 1.55ms | 2.14ms | 2.75ms |
| Hono      |      58,724 |     1.02x |    33% | 1.84ms | 2.44ms | 3.55ms |
| Elysia    |      65,130 |     1.14x |    42% | 1.60ms | 2.53ms | 3.25ms |
| Express   |      27,621 |     0.48x |     9% | 3.65ms | 6.56ms | 9.08ms |
| Fastify   |      39,371 |     0.69x |     8% | 2.33ms | 4.88ms | 6.27ms |
| Koa       |      27,960 |     0.49x |    11% | 3.49ms | 6.59ms | 7.60ms |

  Yatta dispatch adds about 3.1µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 42%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
