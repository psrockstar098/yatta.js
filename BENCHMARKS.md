# Yatta Benchmarks

> Last run: `2026-12-29T14:03:40Z` · commit [`73a1896`](https://github.com/psrockstar098/yatta.js/commit/73a18961d1d4535f562608c279a6da846af7fa9d) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 42.8 ms
  • End-to-End Runtime Task Cost    : 0.0072 ms/op
  • Peak RSS Memory        : 186.7 MB
  • RSS Heap Memory             : 65.27 MB
  • Raw Worker IPC Round-Trip      : 0.0069 ms/op
  • Scheduler + Graph Overhead     : 0.0003 ms/op
  • Settled Cooldown RSS   : 58.5 MB (Clean GC release)
  • V8/JSC Heap Used             : 8.97 MB
  • Worker Fleet Event Loop Lag : 10.09 ms (Zero event-loop freezing ⚡)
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
| Yatta     |     128,362 |     1.00x |    29% | 0.86ms | 1.21ms | 1.52ms |
| Raw Bun   |     143,172 |     1.12x |    25% | 0.78ms | 0.88ms | 1.37ms |
| Hono      |     126,605 |     0.99x |    32% | 0.88ms | 1.14ms | 1.49ms |
| Elysia    |     135,443 |     1.06x |    20% | 0.79ms | 1.16ms | 1.49ms |
| Express   |      69,055 |     0.54x |     4% | 1.53ms | 2.40ms | 3.46ms |
| Fastify   |      89,514 |     0.70x |     3% | 1.16ms | 1.87ms | 2.46ms |
| Koa       |      70,267 |     0.55x |     6% | 1.49ms | 2.32ms | 2.94ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               19,024 |       0.24 |       0.25 |       0.25 |       0.25 |
|         100 |     0.6 ms |              168,274 |       0.22 |       0.41 |       0.47 |       0.47 |
|         500 |     1.3 ms |              392,574 |       0.49 |       0.74 |       0.82 |       0.87 |
|        1000 |     2.9 ms |              339,584 |       1.82 |       2.38 |       2.65 |       2.70 |
|        5000 |    12.2 ms |              408,849 |       7.61 |       8.71 |       8.86 |       8.90 |
|       10000 |    21.4 ms |              466,935 |      10.60 |      15.44 |      16.51 |      16.57 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    4.4 ms |            227,937 |     2.00 |     2.79 |     3.47 |       3.54 |     3.54 |
|        5000 |   14.2 ms |            352,897 |     6.69 |     7.36 |     8.85 |       8.88 |     8.88 |
|       10000 |   24.8 ms |            402,630 |    13.08 |    18.01 |    18.40 |      18.41 |    18.41 |
|       25000 |   41.9 ms |            596,066 |    21.25 |    29.62 |    30.70 |      30.78 |    30.81 |
|       50000 |   76.8 ms |            650,915 |    38.71 |    54.12 |    56.37 |      56.59 |    56.59 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.8 ms |            173,495 |     2.16 |     3.12 |     3.41 |       3.73 |     3.73 |
|        5000 |   14.1 ms |            353,499 |     6.78 |    10.60 |    10.92 |      10.92 |    10.92 |
|       10000 |   27.9 ms |            358,819 |    14.86 |    22.30 |    22.74 |      22.83 |    22.84 |
|       25000 |   70.8 ms |            353,174 |    35.04 |    54.83 |    58.29 |      58.43 |    58.43 |
|       50000 |  142.9 ms |            350,013 |    70.23 |   111.08 |   118.04 |     118.38 |   118.39 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   10.2 ms |             97,614 |     6.03 |     8.79 |     9.41 |       9.46 |     9.46 |
|        5000 |   35.3 ms |            141,660 |    17.52 |    30.33 |    33.21 |      33.65 |    33.70 |
|       10000 |   71.4 ms |            140,027 |    33.33 |    57.86 |    67.34 |      68.44 |    68.53 |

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
  • Raw Worker IPC Round-Trip      : 0.0069 ms/op
  • End-to-End Runtime Task Cost    : 0.0072 ms/op
  • Scheduler + Graph Overhead     : 0.0003 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.5 ms |               19,024 |       0.24 |       0.25 |       0.25 |       0.25 |
|         100 |     0.6 ms |              168,274 |       0.22 |       0.41 |       0.47 |       0.47 |
|         500 |     1.3 ms |              392,574 |       0.49 |       0.74 |       0.82 |       0.87 |
|        1000 |     2.9 ms |              339,584 |       1.82 |       2.38 |       2.65 |       2.70 |
|        5000 |    12.2 ms |              408,849 |       7.61 |       8.71 |       8.86 |       8.90 |
|       10000 |    21.4 ms |              466,935 |      10.60 |      15.44 |      16.51 |      16.57 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.09 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 65.27 MB
  • V8/JSC Heap Used             : 8.97 MB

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
| 1 CPU + 1 IO  |       2 |   32.4 ms |            308,464 |    16.61 |    22.01 |    22.88 |    22.90 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   24.2 ms |            413,638 |    12.98 |    17.17 |    18.13 |    18.13 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   18.2 ms |            550,385 |     7.65 |    13.16 |    13.50 |    13.58 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   15.8 ms |            634,343 |     7.55 |    11.36 |    11.41 |    11.48 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 42.8 ms
  • Peak Throughput Rate       : 584,082 ops/sec
  • Latency Distribution       : p50: 21.02ms | p90: 30.85ms | p99: 31.25ms | p99.9: 31.33ms | Max: 31.33ms
  • Memory (RSS)               : Baseline: 94.1 MB | Peak: 109.2 MB | Cooldown: 82.9 MB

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
|        1000 |    4.4 ms |            227,937 |     2.00 |     2.79 |     3.47 |       3.54 |     3.54 |
|        5000 |   14.2 ms |            352,897 |     6.69 |     7.36 |     8.85 |       8.88 |     8.88 |
|       10000 |   24.8 ms |            402,630 |    13.08 |    18.01 |    18.40 |      18.41 |    18.41 |
|       25000 |   41.9 ms |            596,066 |    21.25 |    29.62 |    30.70 |      30.78 |    30.81 |
|       50000 |   76.8 ms |            650,915 |    38.71 |    54.12 |    56.37 |      56.59 |    56.59 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.8 ms |            173,495 |     2.16 |     3.12 |     3.41 |       3.73 |     3.73 |
|        5000 |   14.1 ms |            353,499 |     6.78 |    10.60 |    10.92 |      10.92 |    10.92 |
|       10000 |   27.9 ms |            358,819 |    14.86 |    22.30 |    22.74 |      22.83 |    22.84 |
|       25000 |   70.8 ms |            353,174 |    35.04 |    54.83 |    58.29 |      58.43 |    58.43 |
|       50000 |  142.9 ms |            350,013 |    70.23 |   111.08 |   118.04 |     118.38 |   118.39 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |   10.2 ms |             97,614 |     6.03 |     8.79 |     9.41 |       9.46 |     9.46 |
|        5000 |   35.3 ms |            141,660 |    17.52 |    30.33 |    33.21 |      33.65 |    33.70 |
|       10000 |   71.4 ms |            140,027 |    33.33 |    57.86 |    67.34 |      68.44 |    68.53 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 186.7 MB
  • Settled Cooldown RSS   : 58.5 MB (Clean GC release)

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
| Yatta     |     128,362 |     1.00x |    29% | 0.86ms | 1.21ms | 1.52ms |
| Raw Bun   |     143,172 |     1.12x |    25% | 0.78ms | 0.88ms | 1.37ms |
| Hono      |     126,605 |     0.99x |    32% | 0.88ms | 1.14ms | 1.49ms |
| Elysia    |     135,443 |     1.06x |    20% | 0.79ms | 1.16ms | 1.49ms |
| Express   |      69,055 |     0.54x |     4% | 1.53ms | 2.40ms | 3.46ms |
| Fastify   |      89,514 |     0.70x |     3% | 1.16ms | 1.87ms | 2.46ms |
| Koa       |      70,267 |     0.55x |     6% | 1.49ms | 2.32ms | 2.94ms |

  Yatta vs Raw Bun gap (12%) is inside run-to-run spread (Yatta 29%, Raw 25%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 32%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
