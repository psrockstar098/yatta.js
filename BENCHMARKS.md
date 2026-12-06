# Yatta Benchmarks

> Last run: `2026-12-06T14:50:02Z` · commit [`5972113`](https://github.com/psrockstar098/yatta.js/commit/5972113143bb2923fc8930d0a43f6a1af6b601e2) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 82.9 ms
  • End-to-End Runtime Task Cost    : 0.0389 ms/op
  • Peak RSS Memory        : 235.8 MB
  • RSS Heap Memory             : 93.47 MB
  • Raw Worker IPC Round-Trip      : 0.0390 ms/op
  • Scheduler + Graph Overhead     : -0.0001 ms/op
  • Settled Cooldown RSS   : 75.4 MB (Clean GC release)
  • V8/JSC Heap Used             : 8.25 MB
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)
```

## Framework comparison

Head-to-head HTTP throughput: one `GET /json` route per framework,
20,000 requests at 100 concurrent connections (keep-alive).
Each framework is measured in its own process, three times, and the median is
reported. `Spread` is how far apart a framework's own runs were — if two
frameworks are within each other's spread, the data does not separate them.

| Framework | Requests/sec | vs Yatta | Spread | p50 | p95 | p99 |
|-----------|-------------:|---------:|-------:|----:|----:|----:|
| Yatta     |      70,685 |     1.00x |    18% | 1.44ms | 2.58ms | 3.20ms |
| Raw Bun   |      67,132 |     0.95x |    15% | 1.40ms | 2.81ms | 3.93ms |
| Hono      |      67,501 |     0.95x |    11% | 1.36ms | 2.66ms | 3.07ms |
| Elysia    |      69,466 |     0.98x |    11% | 1.43ms | 2.53ms | 3.33ms |
| Express   |      26,622 |     0.38x |     2% | 3.41ms | 6.50ms | 10.12ms |
| Fastify   |      37,969 |     0.54x |     7% | 2.35ms | 4.45ms | 5.73ms |
| Koa       |      30,547 |     0.43x |     9% | 3.07ms | 5.92ms | 7.33ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,333 |       0.35 |       0.36 |       0.36 |       0.36 |
|         100 |     0.8 ms |              121,920 |       0.38 |       0.49 |       0.52 |       0.52 |
|         500 |     2.0 ms |              249,574 |       0.96 |       1.41 |       1.46 |       1.50 |
|        1000 |     4.5 ms |              222,472 |       1.75 |       2.54 |       2.58 |       2.64 |
|        5000 |    23.9 ms |              209,210 |      12.99 |      17.07 |      17.12 |      17.13 |
|       10000 |    47.5 ms |              210,623 |      21.94 |      38.39 |      38.81 |      39.23 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.5 ms |            118,314 |     3.63 |     4.34 |     5.59 |       5.93 |     5.93 |
|        5000 |   18.8 ms |            265,635 |     8.57 |    10.86 |    12.23 |      12.26 |    12.26 |
|       10000 |   38.4 ms |            260,658 |    21.38 |    29.48 |    30.06 |      30.29 |    30.29 |
|       25000 |   73.2 ms |            341,672 |    38.27 |    48.76 |    51.02 |      51.23 |    51.24 |
|       50000 |  133.8 ms |            373,752 |    72.17 |    99.36 |   103.57 |     103.99 |   104.03 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.5 ms |             80,138 |     5.10 |     9.28 |    11.03 |      11.12 |    11.12 |
|        5000 |   39.0 ms |            128,289 |    19.25 |    29.39 |    30.37 |      30.44 |    30.44 |
|       10000 |   93.6 ms |            106,829 |    51.28 |    82.75 |    84.82 |      84.95 |    84.95 |
|       25000 |  244.1 ms |            102,421 |   133.60 |   215.14 |   225.93 |     226.44 |   226.46 |
|       50000 |  489.1 ms |            102,219 |   242.52 |   417.38 |   451.33 |     452.37 |   452.43 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   26.1 ms |             38,386 |    13.04 |    20.70 |    24.69 |      25.08 |    25.08 |
|        5000 |   95.1 ms |             52,569 |    52.66 |    84.13 |    91.66 |      92.75 |    92.84 |
|       10000 |  184.4 ms |             54,232 |    92.48 |   162.93 |   178.39 |     180.66 |   180.87 |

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
  • Raw Worker IPC Round-Trip      : 0.0390 ms/op
  • End-to-End Runtime Task Cost    : 0.0389 ms/op
  • Scheduler + Graph Overhead     : -0.0001 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,333 |       0.35 |       0.36 |       0.36 |       0.36 |
|         100 |     0.8 ms |              121,920 |       0.38 |       0.49 |       0.52 |       0.52 |
|         500 |     2.0 ms |              249,574 |       0.96 |       1.41 |       1.46 |       1.50 |
|        1000 |     4.5 ms |              222,472 |       1.75 |       2.54 |       2.58 |       2.64 |
|        5000 |    23.9 ms |              209,210 |      12.99 |      17.07 |      17.12 |      17.13 |
|       10000 |    47.5 ms |              210,623 |      21.94 |      38.39 |      38.81 |      39.23 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.12 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 93.47 MB
  • V8/JSC Heap Used             : 8.25 MB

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
| 1 CPU + 1 IO  |       2 |   49.1 ms |            203,862 |    26.18 |    37.12 |    37.56 |    37.73 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   36.1 ms |            277,298 |    18.15 |    26.39 |    26.88 |    27.00 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   33.7 ms |            296,669 |    15.94 |    25.15 |    25.95 |    26.44 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   31.9 ms |            313,291 |    14.36 |    23.30 |    23.68 |    23.71 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 82.9 ms
  • Peak Throughput Rate       : 301,428 ops/sec
  • Latency Distribution       : p50: 38.81ms | p90: 63.75ms | p99: 64.66ms | p99.9: 64.67ms | Max: 64.68ms
  • Memory (RSS)               : Baseline: 102.0 MB | Peak: 134.7 MB | Cooldown: 105.8 MB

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
|        1000 |    8.5 ms |            118,314 |     3.63 |     4.34 |     5.59 |       5.93 |     5.93 |
|        5000 |   18.8 ms |            265,635 |     8.57 |    10.86 |    12.23 |      12.26 |    12.26 |
|       10000 |   38.4 ms |            260,658 |    21.38 |    29.48 |    30.06 |      30.29 |    30.29 |
|       25000 |   73.2 ms |            341,672 |    38.27 |    48.76 |    51.02 |      51.23 |    51.24 |
|       50000 |  133.8 ms |            373,752 |    72.17 |    99.36 |   103.57 |     103.99 |   104.03 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.5 ms |             80,138 |     5.10 |     9.28 |    11.03 |      11.12 |    11.12 |
|        5000 |   39.0 ms |            128,289 |    19.25 |    29.39 |    30.37 |      30.44 |    30.44 |
|       10000 |   93.6 ms |            106,829 |    51.28 |    82.75 |    84.82 |      84.95 |    84.95 |
|       25000 |  244.1 ms |            102,421 |   133.60 |   215.14 |   225.93 |     226.44 |   226.46 |
|       50000 |  489.1 ms |            102,219 |   242.52 |   417.38 |   451.33 |     452.37 |   452.43 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   26.1 ms |             38,386 |    13.04 |    20.70 |    24.69 |      25.08 |    25.08 |
|        5000 |   95.1 ms |             52,569 |    52.66 |    84.13 |    91.66 |      92.75 |    92.84 |
|       10000 |  184.4 ms |             54,232 |    92.48 |   162.93 |   178.39 |     180.66 |   180.87 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 235.8 MB
  • Settled Cooldown RSS   : 75.4 MB (Clean GC release)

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
| Yatta     |      70,685 |     1.00x |    18% | 1.44ms | 2.58ms | 3.20ms |
| Raw Bun   |      67,132 |     0.95x |    15% | 1.40ms | 2.81ms | 3.93ms |
| Hono      |      67,501 |     0.95x |    11% | 1.36ms | 2.66ms | 3.07ms |
| Elysia    |      69,466 |     0.98x |    11% | 1.43ms | 2.53ms | 3.33ms |
| Express   |      26,622 |     0.38x |     2% | 3.41ms | 6.50ms | 10.12ms |
| Fastify   |      37,969 |     0.54x |     7% | 2.35ms | 4.45ms | 5.73ms |
| Koa       |      30,547 |     0.43x |     9% | 3.07ms | 5.92ms | 7.33ms |

  Yatta dispatch adds about -0.7µs per request over a
  handler that returns a static Response. That is the whole cost of routing.

  Note: Yatta's own spread is 18%, so differences smaller
  than that are not resolved by this benchmark. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
