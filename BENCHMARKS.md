# Yatta Benchmarks

> Last run: `2026-12-28T02:51:29Z` · commit [`a4cffa2`](https://github.com/psrockstar098/yatta.js/commit/a4cffa215320ef9e5e319e7db3b23f34e77eb970) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 66.9 ms
  • End-to-End Runtime Task Cost    : 0.0255 ms/op
  • Peak RSS Memory        : 183.6 MB
  • RSS Heap Memory             : 69.55 MB
  • Raw Worker IPC Round-Trip      : 0.0223 ms/op
  • Scheduler + Graph Overhead     : 0.0032 ms/op
  • Settled Cooldown RSS   : 143.7 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.54 MB
  • Worker Fleet Event Loop Lag : 10.17 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      72,632 |     1.00x |     5% | 1.53ms | 1.93ms | 2.38ms |
| Raw Bun   |      70,566 |     0.97x |    14% | 1.34ms | 3.06ms | 3.18ms |
| Hono      |      75,570 |     1.04x |     5% | 1.43ms | 2.01ms | 2.74ms |
| Elysia    |      73,443 |     1.01x |     4% | 1.35ms | 2.33ms | 3.24ms |
| Express   |      39,388 |     0.54x |    13% | 2.59ms | 4.15ms | 5.22ms |
| Fastify   |      53,983 |     0.74x |    13% | 1.95ms | 3.09ms | 3.68ms |
| Koa       |      43,306 |     0.60x |    21% | 2.33ms | 3.89ms | 4.87ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,820 |       0.29 |       0.30 |       0.30 |       0.30 |
|         100 |     0.7 ms |              145,873 |       0.23 |       0.38 |       0.40 |       0.40 |
|         500 |     1.7 ms |              291,848 |       0.80 |       1.29 |       1.38 |       1.40 |
|        1000 |     2.8 ms |              361,905 |       1.46 |       2.24 |       2.39 |       2.42 |
|        5000 |    18.3 ms |              273,717 |       9.63 |      12.84 |      13.57 |      13.65 |
|       10000 |    32.5 ms |              307,762 |      16.99 |      25.20 |      25.47 |      25.50 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    6.7 ms |            148,310 |     3.05 |     4.21 |     4.99 |       5.09 |     5.09 |
|        5000 |   25.5 ms |            195,772 |    12.72 |    18.49 |    18.80 |      18.82 |    18.82 |
|       10000 |   33.7 ms |            296,634 |    16.59 |    23.62 |    24.06 |      24.27 |    24.28 |
|       25000 |   77.5 ms |            322,411 |    39.65 |    57.95 |    60.84 |      60.88 |    60.89 |
|       50000 |  139.1 ms |            359,581 |    79.61 |   108.23 |   114.56 |     114.70 |   114.71 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.5 ms |            180,239 |     2.53 |     3.60 |     4.45 |       4.69 |     4.69 |
|        5000 |   20.6 ms |            243,133 |     9.95 |    15.81 |    16.42 |      16.44 |    16.44 |
|       10000 |   45.2 ms |            221,217 |    24.48 |    37.28 |    37.97 |      38.36 |    38.37 |
|       25000 |  112.0 ms |            223,230 |    58.29 |    94.67 |   101.02 |     101.13 |   101.15 |
|       50000 |  196.0 ms |            255,159 |   101.87 |   155.95 |   167.20 |     167.72 |   167.75 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.4 ms |             61,140 |     8.94 |    14.25 |    15.26 |      15.41 |    15.41 |
|        5000 |   61.0 ms |             81,904 |    35.48 |    54.57 |    58.62 |      59.19 |    59.27 |
|       10000 |  122.7 ms |             81,519 |    59.57 |   103.84 |   117.45 |     119.22 |   119.44 |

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
  • Raw Worker IPC Round-Trip      : 0.0223 ms/op
  • End-to-End Runtime Task Cost    : 0.0255 ms/op
  • Scheduler + Graph Overhead     : 0.0032 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.7 ms |               14,820 |       0.29 |       0.30 |       0.30 |       0.30 |
|         100 |     0.7 ms |              145,873 |       0.23 |       0.38 |       0.40 |       0.40 |
|         500 |     1.7 ms |              291,848 |       0.80 |       1.29 |       1.38 |       1.40 |
|        1000 |     2.8 ms |              361,905 |       1.46 |       2.24 |       2.39 |       2.42 |
|        5000 |    18.3 ms |              273,717 |       9.63 |      12.84 |      13.57 |      13.65 |
|       10000 |    32.5 ms |              307,762 |      16.99 |      25.20 |      25.47 |      25.50 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.17 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.55 MB
  • V8/JSC Heap Used             : 13.54 MB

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
| 1 CPU + 1 IO  |       2 |   43.6 ms |            229,393 |    21.03 |    31.93 |    32.85 |    33.12 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   32.1 ms |            311,897 |    18.57 |    26.59 |    26.77 |    26.82 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   21.8 ms |            457,796 |    11.54 |    15.10 |    15.66 |    15.80 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   26.4 ms |            378,558 |    13.24 |    20.49 |    20.56 |    20.56 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 66.9 ms
  • Peak Throughput Rate       : 373,712 ops/sec
  • Latency Distribution       : p50: 35.07ms | p90: 49.32ms | p99: 51.36ms | p99.9: 51.47ms | Max: 51.50ms
  • Memory (RSS)               : Baseline: 96.2 MB | Peak: 109.4 MB | Cooldown: 83.1 MB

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
|        1000 |    6.7 ms |            148,310 |     3.05 |     4.21 |     4.99 |       5.09 |     5.09 |
|        5000 |   25.5 ms |            195,772 |    12.72 |    18.49 |    18.80 |      18.82 |    18.82 |
|       10000 |   33.7 ms |            296,634 |    16.59 |    23.62 |    24.06 |      24.27 |    24.28 |
|       25000 |   77.5 ms |            322,411 |    39.65 |    57.95 |    60.84 |      60.88 |    60.89 |
|       50000 |  139.1 ms |            359,581 |    79.61 |   108.23 |   114.56 |     114.70 |   114.71 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.5 ms |            180,239 |     2.53 |     3.60 |     4.45 |       4.69 |     4.69 |
|        5000 |   20.6 ms |            243,133 |     9.95 |    15.81 |    16.42 |      16.44 |    16.44 |
|       10000 |   45.2 ms |            221,217 |    24.48 |    37.28 |    37.97 |      38.36 |    38.37 |
|       25000 |  112.0 ms |            223,230 |    58.29 |    94.67 |   101.02 |     101.13 |   101.15 |
|       50000 |  196.0 ms |            255,159 |   101.87 |   155.95 |   167.20 |     167.72 |   167.75 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   16.4 ms |             61,140 |     8.94 |    14.25 |    15.26 |      15.41 |    15.41 |
|        5000 |   61.0 ms |             81,904 |    35.48 |    54.57 |    58.62 |      59.19 |    59.27 |
|       10000 |  122.7 ms |             81,519 |    59.57 |   103.84 |   117.45 |     119.22 |   119.44 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 183.6 MB
  • Settled Cooldown RSS   : 143.7 MB (Clean GC release)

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
| Yatta     |      72,632 |     1.00x |     5% | 1.53ms | 1.93ms | 2.38ms |
| Raw Bun   |      70,566 |     0.97x |    14% | 1.34ms | 3.06ms | 3.18ms |
| Hono      |      75,570 |     1.04x |     5% | 1.43ms | 2.01ms | 2.74ms |
| Elysia    |      73,443 |     1.01x |     4% | 1.35ms | 2.33ms | 3.24ms |
| Express   |      39,388 |     0.54x |    13% | 2.59ms | 4.15ms | 5.22ms |
| Fastify   |      53,983 |     0.74x |    13% | 1.95ms | 3.09ms | 3.68ms |
| Koa       |      43,306 |     0.60x |    21% | 2.33ms | 3.89ms | 4.87ms |

  Yatta vs Raw Bun gap (3%) is inside run-to-run spread (Yatta 5%, Raw 14%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 21%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
