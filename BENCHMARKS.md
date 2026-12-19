# Yatta Benchmarks

> Last run: `2026-12-19T10:54:13Z` · commit [`1114518`](https://github.com/psrockstar098/yatta.js/commit/111451818b3a5f3bc4a2f6747b0c2b0910503231) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 101.1 ms
  • End-to-End Runtime Task Cost    : 0.0322 ms/op
  • Peak RSS Memory        : 180.0 MB
  • RSS Heap Memory             : 96.04 MB
  • Raw Worker IPC Round-Trip      : 0.0266 ms/op
  • Scheduler + Graph Overhead     : 0.0056 ms/op
  • Settled Cooldown RSS   : 142.2 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.78 MB
  • Worker Fleet Event Loop Lag : 10.15 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      49,349 |     1.00x |    18% | 2.07ms | 2.99ms | 4.77ms |
| Raw Bun   |      38,005 |     0.77x |    12% | 2.30ms | 4.89ms | 5.04ms |
| Hono      |      45,882 |     0.93x |     9% | 2.14ms | 4.22ms | 4.96ms |
| Elysia    |      42,257 |     0.86x |    12% | 2.08ms | 4.37ms | 5.09ms |
| Express   |      26,400 |     0.53x |     6% | 3.37ms | 6.53ms | 7.58ms |
| Fastify   |      39,182 |     0.79x |     8% | 2.52ms | 4.16ms | 4.96ms |
| Koa       |      29,100 |     0.59x |    19% | 3.16ms | 5.92ms | 6.87ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,869 |       0.31 |       0.34 |       0.34 |       0.34 |
|         100 |     0.9 ms |              105,798 |       0.37 |       0.48 |       0.51 |       0.51 |
|         500 |     1.5 ms |              326,993 |       0.77 |       1.11 |       1.16 |       1.19 |
|        1000 |     3.6 ms |              276,855 |       1.83 |       2.69 |       2.72 |       2.75 |
|        5000 |    19.7 ms |              253,711 |      10.30 |      13.22 |      13.36 |      13.40 |
|       10000 |    44.0 ms |              227,266 |      21.37 |      33.60 |      33.90 |      34.03 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    7.2 ms |            139,656 |     3.31 |     4.70 |     5.83 |       5.94 |     5.94 |
|        5000 |   25.4 ms |            197,217 |    10.97 |    17.10 |    17.59 |      17.60 |    17.60 |
|       10000 |   43.0 ms |            232,552 |    23.76 |    34.45 |    34.94 |      35.03 |    35.03 |
|       25000 |  100.3 ms |            249,166 |    49.64 |    75.15 |    77.28 |      77.70 |    77.72 |
|       50000 |  200.7 ms |            249,146 |    99.96 |   152.78 |   165.19 |     165.71 |   165.73 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.1 ms |             82,412 |     5.59 |     8.27 |     9.58 |       9.83 |     9.83 |
|        5000 |   52.8 ms |             94,635 |    28.35 |    40.10 |    41.13 |      41.17 |    41.17 |
|       10000 |  100.9 ms |             99,064 |    48.03 |    88.79 |    91.69 |      91.76 |    91.77 |
|       25000 |  214.9 ms |            116,320 |   113.71 |   186.58 |   197.53 |     198.18 |   198.20 |
|       50000 |  491.3 ms |            101,770 |   253.27 |   426.90 |   454.60 |     456.96 |   457.02 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   25.9 ms |             38,594 |    14.63 |    21.21 |    24.12 |      24.41 |    24.41 |
|        5000 |   97.9 ms |             51,059 |    44.56 |    77.51 |    94.52 |      95.78 |    95.89 |
|       10000 |  172.9 ms |             57,824 |    83.92 |   146.42 |   165.94 |     169.23 |   169.57 |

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
  • Raw Worker IPC Round-Trip      : 0.0266 ms/op
  • End-to-End Runtime Task Cost    : 0.0322 ms/op
  • Scheduler + Graph Overhead     : 0.0056 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,869 |       0.31 |       0.34 |       0.34 |       0.34 |
|         100 |     0.9 ms |              105,798 |       0.37 |       0.48 |       0.51 |       0.51 |
|         500 |     1.5 ms |              326,993 |       0.77 |       1.11 |       1.16 |       1.19 |
|        1000 |     3.6 ms |              276,855 |       1.83 |       2.69 |       2.72 |       2.75 |
|        5000 |    19.7 ms |              253,711 |      10.30 |      13.22 |      13.36 |      13.40 |
|       10000 |    44.0 ms |              227,266 |      21.37 |      33.60 |      33.90 |      34.03 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.15 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 96.04 MB
  • V8/JSC Heap Used             : 13.78 MB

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
| 1 CPU + 1 IO  |       2 |   50.7 ms |            197,140 |    25.78 |    37.57 |    38.09 |    38.32 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   42.3 ms |            236,626 |    22.26 |    32.72 |    32.96 |    33.00 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   42.6 ms |            234,951 |    20.59 |    33.95 |    34.73 |    35.13 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   38.7 ms |            258,658 |    18.57 |    30.43 |    30.64 |    30.67 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 101.1 ms
  • Peak Throughput Rate       : 247,190 ops/sec
  • Latency Distribution       : p50: 48.67ms | p90: 80.24ms | p99: 81.87ms | p99.9: 82.46ms | Max: 82.53ms
  • Memory (RSS)               : Baseline: 107.0 MB | Peak: 133.9 MB | Cooldown: 107.4 MB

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
|        1000 |    7.2 ms |            139,656 |     3.31 |     4.70 |     5.83 |       5.94 |     5.94 |
|        5000 |   25.4 ms |            197,217 |    10.97 |    17.10 |    17.59 |      17.60 |    17.60 |
|       10000 |   43.0 ms |            232,552 |    23.76 |    34.45 |    34.94 |      35.03 |    35.03 |
|       25000 |  100.3 ms |            249,166 |    49.64 |    75.15 |    77.28 |      77.70 |    77.72 |
|       50000 |  200.7 ms |            249,146 |    99.96 |   152.78 |   165.19 |     165.71 |   165.73 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.1 ms |             82,412 |     5.59 |     8.27 |     9.58 |       9.83 |     9.83 |
|        5000 |   52.8 ms |             94,635 |    28.35 |    40.10 |    41.13 |      41.17 |    41.17 |
|       10000 |  100.9 ms |             99,064 |    48.03 |    88.79 |    91.69 |      91.76 |    91.77 |
|       25000 |  214.9 ms |            116,320 |   113.71 |   186.58 |   197.53 |     198.18 |   198.20 |
|       50000 |  491.3 ms |            101,770 |   253.27 |   426.90 |   454.60 |     456.96 |   457.02 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   25.9 ms |             38,594 |    14.63 |    21.21 |    24.12 |      24.41 |    24.41 |
|        5000 |   97.9 ms |             51,059 |    44.56 |    77.51 |    94.52 |      95.78 |    95.89 |
|       10000 |  172.9 ms |             57,824 |    83.92 |   146.42 |   165.94 |     169.23 |   169.57 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 180.0 MB
  • Settled Cooldown RSS   : 142.2 MB (Clean GC release)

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
| Yatta     |      49,349 |     1.00x |    18% | 2.07ms | 2.99ms | 4.77ms |
| Raw Bun   |      38,005 |     0.77x |    12% | 2.30ms | 4.89ms | 5.04ms |
| Hono      |      45,882 |     0.93x |     9% | 2.14ms | 4.22ms | 4.96ms |
| Elysia    |      42,257 |     0.86x |    12% | 2.08ms | 4.37ms | 5.09ms |
| Express   |      26,400 |     0.53x |     6% | 3.37ms | 6.53ms | 7.58ms |
| Fastify   |      39,182 |     0.79x |     8% | 2.52ms | 4.16ms | 4.96ms |
| Koa       |      29,100 |     0.59x |    19% | 3.16ms | 5.92ms | 6.87ms |

  Yatta dispatch adds about -6.0µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: worst spread is 19%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
