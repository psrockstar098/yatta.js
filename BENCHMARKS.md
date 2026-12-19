# Yatta Benchmarks

> Last run: `2026-12-19T10:43:44Z` · commit [`8adf66e`](https://github.com/psrockstar098/yatta.js/commit/8adf66ebdbe4dc19781c9cb1c45f9b394aa0de4f) · `ubuntu-latest`, Bun 1.4.2
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 108.8 ms
  • End-to-End Runtime Task Cost    : 0.0408 ms/op
  • Peak RSS Memory        : 181.5 MB
  • RSS Heap Memory             : 81.64 MB
  • Raw Worker IPC Round-Trip      : 0.0293 ms/op
  • Scheduler + Graph Overhead     : 0.0115 ms/op
  • Settled Cooldown RSS   : 150.3 MB (Clean GC release)
  • V8/JSC Heap Used             : 1.23 MB
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)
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
| Yatta     |      48,065 |     1.00x |    14% | 1.91ms | 3.82ms | 4.16ms |
| Raw Bun   |      46,786 |     0.97x |    10% | 2.09ms | 3.96ms | 4.76ms |
| Hono      |      49,560 |     1.03x |    15% | 1.88ms | 3.23ms | 3.83ms |
| Elysia    |      49,048 |     1.02x |    14% | 1.79ms | 3.70ms | 4.75ms |
| Express   |      19,055 |     0.40x |     6% | 4.72ms | 8.48ms | 9.25ms |
| Fastify   |      27,786 |     0.58x |    14% | 3.25ms | 6.51ms | 7.43ms |
| Koa       |      19,880 |     0.41x |    13% | 4.46ms | 8.23ms | 8.84ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               16,717 |       0.31 |       0.31 |       0.31 |       0.31 |
|         100 |     1.0 ms |               99,887 |       0.27 |       0.68 |       0.69 |       0.69 |
|         500 |     1.7 ms |              288,475 |       0.90 |       1.33 |       1.38 |       1.41 |
|        1000 |     3.8 ms |              261,550 |       1.95 |       2.87 |       2.90 |       2.92 |
|        5000 |    24.3 ms |              205,641 |      12.90 |      16.57 |      16.68 |      16.93 |
|       10000 |    49.6 ms |              201,721 |      23.67 |      38.97 |      39.40 |      39.41 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.5 ms |            118,084 |     3.70 |     5.30 |     6.75 |       6.88 |     6.88 |
|        5000 |   22.5 ms |            222,543 |    10.18 |    14.36 |    15.40 |      15.41 |    15.41 |
|       10000 |   40.1 ms |            249,157 |    19.77 |    28.61 |    31.60 |      31.84 |    31.85 |
|       25000 |   97.4 ms |            256,758 |    43.88 |    67.85 |    72.18 |      72.24 |    72.25 |
|       50000 |  199.0 ms |            251,230 |    96.03 |   154.79 |   170.55 |     171.13 |   171.16 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.5 ms |             80,005 |     5.80 |     9.05 |    11.06 |      11.25 |    11.25 |
|        5000 |   47.8 ms |            104,629 |    26.86 |    38.43 |    39.38 |      39.39 |    39.41 |
|       10000 |   97.4 ms |            102,643 |    44.98 |    79.99 |    82.51 |      82.58 |    82.58 |
|       25000 |  241.6 ms |            103,494 |   117.23 |   209.97 |   220.10 |     220.74 |   220.75 |
|       50000 |  479.2 ms |            104,331 |   238.64 |   402.93 |   440.57 |     442.12 |   442.26 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   25.5 ms |             39,210 |    13.93 |    21.91 |    24.18 |      24.56 |    24.56 |
|        5000 |  109.6 ms |             45,628 |    61.15 |    96.55 |   103.86 |     105.42 |   105.55 |
|       10000 |  221.9 ms |             45,071 |   112.86 |   184.72 |   212.09 |     215.68 |   216.02 |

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
  • Raw Worker IPC Round-Trip      : 0.0293 ms/op
  • End-to-End Runtime Task Cost    : 0.0408 ms/op
  • Scheduler + Graph Overhead     : 0.0115 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               16,717 |       0.31 |       0.31 |       0.31 |       0.31 |
|         100 |     1.0 ms |               99,887 |       0.27 |       0.68 |       0.69 |       0.69 |
|         500 |     1.7 ms |              288,475 |       0.90 |       1.33 |       1.38 |       1.41 |
|        1000 |     3.8 ms |              261,550 |       1.95 |       2.87 |       2.90 |       2.92 |
|        5000 |    24.3 ms |              205,641 |      12.90 |      16.57 |      16.68 |      16.93 |
|       10000 |    49.6 ms |              201,721 |      23.67 |      38.97 |      39.40 |      39.41 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.10 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 81.64 MB
  • V8/JSC Heap Used             : 1.23 MB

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
| 1 CPU + 1 IO  |       2 |   48.8 ms |            205,051 |    20.92 |    34.90 |    37.78 |    37.91 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 1 CPU + 2 IO  |       3 |   46.8 ms |            213,620 |    26.33 |    35.32 |    35.67 |    35.70 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 1 IO  |       3 |   35.1 ms |            284,651 |    15.27 |    27.20 |    27.73 |    27.81 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
| 2 CPU + 2 IO  |       4 |   39.1 ms |            255,625 |    18.12 |    30.41 |    31.03 |    31.10 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
[ModuleGraph] Bun.ModuleGraph is unavailable: subsystem graphs share one module cache and per-tenant globals/env are NOT applied. Not isolated.
  • 25,000 Tasks Completed in  : 108.8 ms
  • Peak Throughput Rate       : 229,829 ops/sec
  • Latency Distribution       : p50: 52.92ms | p90: 83.90ms | p99: 85.27ms | p99.9: 85.64ms | Max: 85.69ms
  • Memory (RSS)               : Baseline: 105.0 MB | Peak: 130.3 MB | Cooldown: 103.6 MB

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
|        1000 |    8.5 ms |            118,084 |     3.70 |     5.30 |     6.75 |       6.88 |     6.88 |
|        5000 |   22.5 ms |            222,543 |    10.18 |    14.36 |    15.40 |      15.41 |    15.41 |
|       10000 |   40.1 ms |            249,157 |    19.77 |    28.61 |    31.60 |      31.84 |    31.85 |
|       25000 |   97.4 ms |            256,758 |    43.88 |    67.85 |    72.18 |      72.24 |    72.25 |
|       50000 |  199.0 ms |            251,230 |    96.03 |   154.79 |   170.55 |     171.13 |   171.16 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   12.5 ms |             80,005 |     5.80 |     9.05 |    11.06 |      11.25 |    11.25 |
|        5000 |   47.8 ms |            104,629 |    26.86 |    38.43 |    39.38 |      39.39 |    39.41 |
|       10000 |   97.4 ms |            102,643 |    44.98 |    79.99 |    82.51 |      82.58 |    82.58 |
|       25000 |  241.6 ms |            103,494 |   117.23 |   209.97 |   220.10 |     220.74 |   220.75 |
|       50000 |  479.2 ms |            104,331 |   238.64 |   402.93 |   440.57 |     442.12 |   442.26 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   25.5 ms |             39,210 |    13.93 |    21.91 |    24.18 |      24.56 |    24.56 |
|        5000 |  109.6 ms |             45,628 |    61.15 |    96.55 |   103.86 |     105.42 |   105.55 |
|       10000 |  221.9 ms |             45,071 |   112.86 |   184.72 |   212.09 |     215.68 |   216.02 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 181.5 MB
  • Settled Cooldown RSS   : 150.3 MB (Clean GC release)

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
| Yatta     |      48,065 |     1.00x |    14% | 1.91ms | 3.82ms | 4.16ms |
| Raw Bun   |      46,786 |     0.97x |    10% | 2.09ms | 3.96ms | 4.76ms |
| Hono      |      49,560 |     1.03x |    15% | 1.88ms | 3.23ms | 3.83ms |
| Elysia    |      49,048 |     1.02x |    14% | 1.79ms | 3.70ms | 4.75ms |
| Express   |      19,055 |     0.40x |     6% | 4.72ms | 8.48ms | 9.25ms |
| Fastify   |      27,786 |     0.58x |    14% | 3.25ms | 6.51ms | 7.43ms |
| Koa       |      19,880 |     0.41x |    13% | 4.46ms | 8.23ms | 8.84ms |

  Yatta vs Raw Bun gap (3%) is inside run-to-run spread (Yatta 14%, Raw 10%) — dispatch overhead not resolved by this benchmark.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
