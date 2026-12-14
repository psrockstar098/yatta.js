# Yatta Benchmarks

> Last run: `2026-12-14T11:26:10Z` · commit [`008a136`](https://github.com/psrockstar098/yatta.js/commit/008a13626cbff6ea98f8c6c12ccde6227ac816a2) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 68.4 ms
  • End-to-End Runtime Task Cost    : 0.0229 ms/op
  • Peak RSS Memory        : 185.6 MB
  • RSS Heap Memory             : 89.13 MB
  • Raw Worker IPC Round-Trip      : 0.0179 ms/op
  • Scheduler + Graph Overhead     : 0.0050 ms/op
  • Settled Cooldown RSS   : 81.3 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.44 MB
  • Worker Fleet Event Loop Lag : 10.16 ms (Zero event-loop freezing ⚡)
```

## Framework comparison

Head-to-head HTTP throughput: one `GET /json` route per framework,
20,000 requests at 100 concurrent connections (keep-alive).
Each framework is measured in its own process, three times, and the median is
reported. `Spread` is how far apart a framework's own runs were — if two
frameworks are within each other's spread, the data does not separate them.

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      68,626 |     1.00x |    11% | 1.31ms | 2.38ms | 3.14ms |
| Raw Bun   |      55,874 |     0.81x |    14% | 1.55ms | 3.20ms | 3.36ms |
| Hono      |      71,798 |     1.05x |    18% | 1.34ms | 2.50ms | 2.98ms |
| Elysia    |      59,021 |     0.86x |    17% | 1.44ms | 3.07ms | 3.26ms |
| Express   |      35,199 |     0.51x |     2% | 2.82ms | 4.76ms | 6.93ms |
| Fastify   |      48,362 |     0.70x |     5% | 1.93ms | 3.43ms | 5.05ms |
| Koa       |      39,868 |     0.58x |     2% | 2.42ms | 4.24ms | 6.29ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               20,379 |       0.23 |       0.25 |       0.25 |       0.25 |
|         100 |     0.9 ms |              116,781 |       0.19 |       0.67 |       0.67 |       0.67 |
|         500 |     1.2 ms |              430,786 |       0.58 |       0.91 |       0.95 |       0.97 |
|        1000 |     2.6 ms |              388,387 |       1.24 |       1.97 |       2.06 |       2.09 |
|        5000 |    13.6 ms |              367,507 |       7.00 |       9.43 |       9.44 |       9.45 |
|       10000 |    26.7 ms |              374,113 |      12.45 |      21.08 |      21.37 |      21.44 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.5 ms |            221,824 |     2.09 |     2.96 |     3.48 |       3.54 |     3.54 |
|        5000 |   12.6 ms |            397,085 |     5.47 |     8.02 |     8.37 |       8.46 |     8.46 |
|       10000 |   27.9 ms |            358,174 |    14.09 |    22.49 |    22.97 |      23.05 |    23.27 |
|       25000 |   63.5 ms |            393,922 |    28.69 |    42.41 |    44.63 |      44.82 |    44.85 |
|       50000 |  123.9 ms |            403,442 |    64.90 |    93.11 |    99.87 |     101.18 |   101.19 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.4 ms |            135,239 |     3.63 |     5.35 |     6.11 |       6.36 |     6.36 |
|        5000 |   34.0 ms |            146,986 |    14.32 |    27.16 |    27.87 |      27.97 |    27.97 |
|       10000 |   59.0 ms |            169,547 |    31.52 |    47.93 |    50.19 |      50.33 |    50.35 |
|       25000 |  150.7 ms |            165,913 |    70.69 |   127.08 |   136.17 |     136.39 |   136.41 |
|       50000 |  331.8 ms |            150,675 |   157.48 |   282.80 |   305.18 |     306.10 |   306.15 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   14.9 ms |             67,115 |     8.38 |    13.19 |    14.15 |      14.33 |    14.33 |
|        5000 |   62.9 ms |             79,527 |    33.40 |    55.19 |    60.02 |      60.51 |    60.54 |
|       10000 |  138.1 ms |             72,401 |    70.68 |   120.76 |   133.35 |     135.57 |   135.79 |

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
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
[1] Layer Overhead Decomposition (Micro-benchmarking 2,000 calls each):
  • Raw Worker IPC Round-Trip      : 0.0179 ms/op
  • End-to-End Runtime Task Cost    : 0.0229 ms/op
  • Scheduler + Graph Overhead     : 0.0050 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               20,379 |       0.23 |       0.25 |       0.25 |       0.25 |
|         100 |     0.9 ms |              116,781 |       0.19 |       0.67 |       0.67 |       0.67 |
|         500 |     1.2 ms |              430,786 |       0.58 |       0.91 |       0.95 |       0.97 |
|        1000 |     2.6 ms |              388,387 |       1.24 |       1.97 |       2.06 |       2.09 |
|        5000 |    13.6 ms |              367,507 |       7.00 |       9.43 |       9.44 |       9.45 |
|       10000 |    26.7 ms |              374,113 |      12.45 |      21.08 |      21.37 |      21.44 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.16 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 89.13 MB
  • V8/JSC Heap Used             : 13.44 MB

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
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 1 IO  |       2 |   30.9 ms |            323,931 |    14.85 |    23.51 |    24.09 |    24.35 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   25.8 ms |            387,927 |    13.70 |    19.24 |    19.43 |    19.46 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   25.1 ms |            398,339 |    11.33 |    16.77 |    18.13 |    18.17 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   24.7 ms |            405,267 |    11.90 |    19.13 |    19.65 |    19.79 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 68.4 ms
  • Peak Throughput Rate       : 365,623 ops/sec
  • Latency Distribution       : p50: 32.17ms | p90: 54.78ms | p99: 55.78ms | p99.9: 55.84ms | Max: 55.84ms
  • Memory (RSS)               : Baseline: 102.6 MB | Peak: 135.8 MB | Cooldown: 87.7 MB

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
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
📊 [WORKLOAD 1] Zero-Delay FastPing (IPC & Scheduler Baseline):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.5 ms |            221,824 |     2.09 |     2.96 |     3.48 |       3.54 |     3.54 |
|        5000 |   12.6 ms |            397,085 |     5.47 |     8.02 |     8.37 |       8.46 |     8.46 |
|       10000 |   27.9 ms |            358,174 |    14.09 |    22.49 |    22.97 |      23.05 |    23.27 |
|       25000 |   63.5 ms |            393,922 |    28.69 |    42.41 |    44.63 |      44.82 |    44.85 |
|       50000 |  123.9 ms |            403,442 |    64.90 |    93.11 |    99.87 |     101.18 |   101.19 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.4 ms |            135,239 |     3.63 |     5.35 |     6.11 |       6.36 |     6.36 |
|        5000 |   34.0 ms |            146,986 |    14.32 |    27.16 |    27.87 |      27.97 |    27.97 |
|       10000 |   59.0 ms |            169,547 |    31.52 |    47.93 |    50.19 |      50.33 |    50.35 |
|       25000 |  150.7 ms |            165,913 |    70.69 |   127.08 |   136.17 |     136.39 |   136.41 |
|       50000 |  331.8 ms |            150,675 |   157.48 |   282.80 |   305.18 |     306.10 |   306.15 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   14.9 ms |             67,115 |     8.38 |    13.19 |    14.15 |      14.33 |    14.33 |
|        5000 |   62.9 ms |             79,527 |    33.40 |    55.19 |    60.02 |      60.51 |    60.54 |
|       10000 |  138.1 ms |             72,401 |    70.68 |   120.76 |   133.35 |     135.57 |   135.79 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 185.6 MB
  • Settled Cooldown RSS   : 81.3 MB (Clean GC release)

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
Load:   20,000 requests, 100 concurrent, keep-alive
Method: one process per framework, 3 repetitions each, median reported

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      68,626 |     1.00x |    11% | 1.31ms | 2.38ms | 3.14ms |
| Raw Bun   |      55,874 |     0.81x |    14% | 1.55ms | 3.20ms | 3.36ms |
| Hono      |      71,798 |     1.05x |    18% | 1.34ms | 2.50ms | 2.98ms |
| Elysia    |      59,021 |     0.86x |    17% | 1.44ms | 3.07ms | 3.26ms |
| Express   |      35,199 |     0.51x |     2% | 2.82ms | 4.76ms | 6.93ms |
| Fastify   |      48,362 |     0.70x |     5% | 1.93ms | 3.43ms | 5.05ms |
| Koa       |      39,868 |     0.58x |     2% | 2.42ms | 4.24ms | 6.29ms |

  Yatta dispatch adds about -3.3µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
