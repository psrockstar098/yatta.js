# Yatta Benchmarks

> Last run: `2026-12-19T11:15:37Z` · commit [`4696cf7`](https://github.com/psrockstar098/yatta.js/commit/4696cf7b7de0294d74cf2022cd805cbd08c4b55e) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 119.1 ms
  • End-to-End Runtime Task Cost    : 0.0418 ms/op
  • Peak RSS Memory        : 202.5 MB
  • RSS Heap Memory             : 81.79 MB
  • Raw Worker IPC Round-Trip      : 0.0245 ms/op
  • Scheduler + Graph Overhead     : 0.0173 ms/op
  • Settled Cooldown RSS   : 73.2 MB (Clean GC release)
  • V8/JSC Heap Used             : 1.24 MB
  • Worker Fleet Event Loop Lag : 10.21 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      58,278 |     1.00x |    14% | 1.68ms | 3.04ms | 3.46ms |
| Raw Bun   |      68,763 |     1.18x |    13% | 1.37ms | 2.46ms | 3.24ms |
| Hono      |      63,876 |     1.10x |    19% | 1.50ms | 2.76ms | 3.22ms |
| Elysia    |      70,585 |     1.21x |    17% | 1.39ms | 2.48ms | 3.18ms |
| Express   |      25,923 |     0.44x |     5% | 3.68ms | 6.76ms | 8.38ms |
| Fastify   |      36,615 |     0.63x |     9% | 2.51ms | 4.90ms | 6.00ms |
| Koa       |      29,355 |     0.50x |     6% | 3.12ms | 6.01ms | 6.98ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     1.5 ms |                6,466 |       0.94 |       1.01 |       1.01 |       1.01 |
|         100 |     1.4 ms |               72,529 |       0.38 |       0.89 |       0.89 |       0.89 |
|         500 |     2.9 ms |              173,119 |       1.58 |       2.33 |       2.44 |       2.48 |
|        1000 |     4.7 ms |              211,856 |       1.96 |       3.04 |       3.11 |       3.12 |
|        5000 |    25.2 ms |              198,722 |      13.81 |      15.77 |      15.78 |      16.81 |
|       10000 |    56.6 ms |              176,597 |      23.63 |      45.47 |      45.80 |      45.82 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.5 ms |            132,669 |     3.28 |     4.74 |     5.99 |       6.10 |     6.10 |
|        5000 |   21.0 ms |            238,250 |     8.99 |    14.15 |    14.71 |      14.72 |    14.72 |
|       10000 |   42.5 ms |            235,277 |    20.76 |    34.11 |    35.08 |      35.11 |    35.11 |
|       25000 |   85.9 ms |            291,199 |    45.24 |    58.07 |    60.29 |      60.35 |    60.38 |
|       50000 |  139.7 ms |            358,035 |    65.64 |    98.19 |   106.91 |     107.46 |   107.47 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.2 ms |             82,235 |     6.17 |     8.95 |    10.52 |      10.88 |    10.88 |
|        5000 |   41.9 ms |            119,382 |    20.48 |    31.18 |    32.28 |      32.44 |    32.45 |
|       10000 |   93.4 ms |            107,017 |    45.83 |    80.45 |    83.58 |      83.67 |    83.68 |
|       25000 |  267.1 ms |             93,586 |   144.38 |   232.42 |   247.78 |     248.16 |   248.19 |
|       50000 |  473.3 ms |            105,650 |   219.69 |   397.65 |   425.53 |     426.96 |   427.41 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   25.3 ms |             39,590 |    14.20 |    21.96 |    23.94 |      24.20 |    24.20 |
|        5000 |  113.3 ms |             44,144 |    56.86 |    95.57 |   108.64 |     110.81 |   111.01 |
|       10000 |  199.4 ms |             50,141 |   100.61 |   175.07 |   191.88 |     193.49 |   193.81 |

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
  • Raw Worker IPC Round-Trip      : 0.0245 ms/op
  • End-to-End Runtime Task Cost    : 0.0418 ms/op
  • Scheduler + Graph Overhead     : 0.0173 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     1.5 ms |                6,466 |       0.94 |       1.01 |       1.01 |       1.01 |
|         100 |     1.4 ms |               72,529 |       0.38 |       0.89 |       0.89 |       0.89 |
|         500 |     2.9 ms |              173,119 |       1.58 |       2.33 |       2.44 |       2.48 |
|        1000 |     4.7 ms |              211,856 |       1.96 |       3.04 |       3.11 |       3.12 |
|        5000 |    25.2 ms |              198,722 |      13.81 |      15.77 |      15.78 |      16.81 |
|       10000 |    56.6 ms |              176,597 |      23.63 |      45.47 |      45.80 |      45.82 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.21 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 81.79 MB
  • V8/JSC Heap Used             : 1.24 MB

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
| 1 CPU + 1 IO  |       2 |   54.0 ms |            185,312 |    27.44 |    40.08 |    40.27 |    40.51 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   56.3 ms |            177,659 |    29.30 |    38.98 |    39.63 |    39.67 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   47.1 ms |            212,184 |    21.83 |    34.43 |    35.29 |    35.49 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   46.8 ms |            213,783 |    21.58 |    32.06 |    32.51 |    32.52 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 119.1 ms
  • Peak Throughput Rate       : 209,953 ops/sec
  • Latency Distribution       : p50: 58.77ms | p90: 93.25ms | p99: 94.50ms | p99.9: 95.16ms | Max: 95.19ms
  • Memory (RSS)               : Baseline: 103.2 MB | Peak: 129.6 MB | Cooldown: 102.7 MB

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
|        1000 |    7.5 ms |            132,669 |     3.28 |     4.74 |     5.99 |       6.10 |     6.10 |
|        5000 |   21.0 ms |            238,250 |     8.99 |    14.15 |    14.71 |      14.72 |    14.72 |
|       10000 |   42.5 ms |            235,277 |    20.76 |    34.11 |    35.08 |      35.11 |    35.11 |
|       25000 |   85.9 ms |            291,199 |    45.24 |    58.07 |    60.29 |      60.35 |    60.38 |
|       50000 |  139.7 ms |            358,035 |    65.64 |    98.19 |   106.91 |     107.46 |   107.47 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.2 ms |             82,235 |     6.17 |     8.95 |    10.52 |      10.88 |    10.88 |
|        5000 |   41.9 ms |            119,382 |    20.48 |    31.18 |    32.28 |      32.44 |    32.45 |
|       10000 |   93.4 ms |            107,017 |    45.83 |    80.45 |    83.58 |      83.67 |    83.68 |
|       25000 |  267.1 ms |             93,586 |   144.38 |   232.42 |   247.78 |     248.16 |   248.19 |
|       50000 |  473.3 ms |            105,650 |   219.69 |   397.65 |   425.53 |     426.96 |   427.41 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   25.3 ms |             39,590 |    14.20 |    21.96 |    23.94 |      24.20 |    24.20 |
|        5000 |  113.3 ms |             44,144 |    56.86 |    95.57 |   108.64 |     110.81 |   111.01 |
|       10000 |  199.4 ms |             50,141 |   100.61 |   175.07 |   191.88 |     193.49 |   193.81 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 202.5 MB
  • Settled Cooldown RSS   : 73.2 MB (Clean GC release)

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
| Yatta     |      58,278 |     1.00x |    14% | 1.68ms | 3.04ms | 3.46ms |
| Raw Bun   |      68,763 |     1.18x |    13% | 1.37ms | 2.46ms | 3.24ms |
| Hono      |      63,876 |     1.10x |    19% | 1.50ms | 2.76ms | 3.22ms |
| Elysia    |      70,585 |     1.21x |    17% | 1.39ms | 2.48ms | 3.18ms |
| Express   |      25,923 |     0.44x |     5% | 3.68ms | 6.76ms | 8.38ms |
| Fastify   |      36,615 |     0.63x |     9% | 2.51ms | 4.90ms | 6.00ms |
| Koa       |      29,355 |     0.50x |     6% | 3.12ms | 6.01ms | 6.98ms |

  Yatta dispatch adds about 2.6µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 19%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
