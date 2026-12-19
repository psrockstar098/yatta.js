# Yatta Benchmarks

> Last run: `2026-12-19T19:11:32Z` · commit [`f81a5ce`](https://github.com/psrockstar098/yatta.js/commit/f81a5ce9db389437d5d592857a4e0b15f39543c9) · `ubuntu-latest`, Bun 1.5.0
>
> Benchmarks run on every push to `main` and weekly via GitHub Actions.
> Numbers come from shared CI runners, so treat them as relative — the trend matters more than any single value.

## Headline metrics

```
  • 25,000 Tasks Completed in  : 40.7 ms
  • End-to-End Runtime Task Cost    : 0.0088 ms/op
  • Peak RSS Memory        : 197.7 MB
  • RSS Heap Memory             : 69.94 MB
  • Raw Worker IPC Round-Trip      : 0.0084 ms/op
  • Scheduler + Graph Overhead     : 0.0004 ms/op
  • Settled Cooldown RSS   : 58.9 MB (Clean GC release)
  • V8/JSC Heap Used             : 13.48 MB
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
| Yatta     |     121,549 |     1.00x |    21% | 0.92ms | 1.27ms | 1.54ms |
| Raw Bun   |     139,947 |     1.15x |     2% | 0.78ms | 1.09ms | 1.41ms |
| Hono      |     124,467 |     1.02x |    23% | 0.88ms | 1.25ms | 1.56ms |
| Elysia    |     137,798 |     1.13x |    26% | 0.80ms | 1.10ms | 1.44ms |
| Express   |      69,480 |     0.57x |     9% | 1.50ms | 2.36ms | 3.36ms |
| Fastify   |      90,611 |     0.75x |     7% | 1.18ms | 1.83ms | 2.36ms |
| Koa       |      71,019 |     0.58x |     7% | 1.50ms | 2.26ms | 2.71ms |

## Throughput ladder (worker runtime)

Fast-ping tasks through the worker fleet, 10 → 10,000 concurrent:

| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               17,607 |       0.32 |       0.34 |       0.34 |       0.34 |
|         100 |     0.4 ms |              227,237 |       0.12 |       0.36 |       0.38 |       0.38 |
|         500 |     1.2 ms |              405,503 |       0.68 |       0.96 |       1.02 |       1.03 |
|        1000 |     2.4 ms |              413,002 |       1.53 |       1.84 |       1.89 |       1.90 |
|        5000 |    11.8 ms |              425,501 |       7.49 |       8.68 |       8.71 |       8.71 |
|       10000 |    19.9 ms |              502,828 |      11.69 |      14.25 |      14.38 |      14.39 |

## Real-world workloads

JSON payload transformation and micro-compute tasks:

| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.3 ms |            120,219 |     3.59 |     5.45 |     6.90 |       6.98 |     6.98 |
|        5000 |   15.2 ms |            328,984 |     7.98 |     8.61 |     8.76 |       8.78 |     8.79 |
|       10000 |   24.3 ms |            411,078 |    13.11 |    17.17 |    17.46 |      17.54 |    17.54 |
|       25000 |   42.9 ms |            582,356 |    23.50 |    30.59 |    31.62 |      31.93 |    31.93 |
|       50000 |   78.4 ms |            638,106 |    39.57 |    55.40 |    57.62 |      57.76 |    57.79 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.3 ms |            187,437 |     2.21 |     3.42 |     3.70 |       3.74 |     3.74 |
|        5000 |   12.7 ms |            393,217 |     6.18 |     9.71 |     9.99 |      10.00 |    10.00 |
|       10000 |   28.9 ms |            346,198 |    15.72 |    23.80 |    24.24 |      24.28 |    24.28 |
|       25000 |   65.6 ms |            381,027 |    33.09 |    54.25 |    56.61 |      56.78 |    56.85 |
|       50000 |  130.8 ms |            382,174 |    64.32 |   104.13 |   112.58 |     112.72 |   112.74 |
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.9 ms |            112,285 |     5.00 |     7.72 |     8.25 |       8.37 |     8.37 |
|        5000 |   34.9 ms |            143,332 |    19.17 |    29.77 |    32.25 |      32.62 |    32.66 |
|       10000 |   68.0 ms |            147,084 |    32.51 |    57.06 |    64.25 |      65.48 |    65.80 |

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
  • Raw Worker IPC Round-Trip      : 0.0084 ms/op
  • End-to-End Runtime Task Cost    : 0.0088 ms/op
  • Scheduler + Graph Overhead     : 0.0004 ms/op

[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):
| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |
|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|
|          10 |     0.6 ms |               17,607 |       0.32 |       0.34 |       0.34 |       0.34 |
|         100 |     0.4 ms |              227,237 |       0.12 |       0.36 |       0.38 |       0.38 |
|         500 |     1.2 ms |              405,503 |       0.68 |       0.96 |       1.02 |       1.03 |
|        1000 |     2.4 ms |              413,002 |       1.53 |       1.84 |       1.89 |       1.90 |
|        5000 |    11.8 ms |              425,501 |       7.49 |       8.68 |       8.71 |       8.71 |
|       10000 |    19.9 ms |              502,828 |      11.69 |      14.25 |      14.38 |      14.39 |

[3] Event Loop Latency Under Heavy Compute Load...
  • Worker Fleet Event Loop Lag : 10.09 ms (Zero event-loop freezing ⚡)

[4] Memory Footprint Post 10,000-Request Burst:
  • RSS Heap Memory             : 69.94 MB
  • V8/JSC Heap Used             : 13.48 MB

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
| 1 CPU + 1 IO  |       2 |   31.7 ms |            315,052 |    16.61 |    23.74 |    23.80 |    23.82 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 1
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 3
| 1 CPU + 2 IO  |       3 |   21.0 ms |            477,148 |     9.19 |    14.74 |    14.76 |    14.76 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 1 (smol: false)
  • Total OS Threads  : 3
| 2 CPU + 1 IO  |       3 |   18.2 ms |            548,809 |     8.36 |    13.42 |    13.58 |    13.66 |
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
| 2 CPU + 2 IO  |       4 |   15.0 ms |            667,214 |     6.88 |    10.07 |    10.10 |    10.10 |

[2] High-Stress Deep Tail Test (25,000 Tasks):
[Yatta Runtime] Fleet active on 4 CPU cores:
  • CPU-Bound Workers : 2
  • I/O-Bound Workers : 2 (smol: false)
  • Total OS Threads  : 4
  • 25,000 Tasks Completed in  : 40.7 ms
  • Peak Throughput Rate       : 614,083 ops/sec
  • Latency Distribution       : p50: 20.95ms | p90: 31.00ms | p99: 31.43ms | p99.9: 31.46ms | Max: 31.46ms
  • Memory (RSS)               : Baseline: 94.3 MB | Peak: 110.6 MB | Cooldown: 82.1 MB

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
|        1000 |    8.3 ms |            120,219 |     3.59 |     5.45 |     6.90 |       6.98 |     6.98 |
|        5000 |   15.2 ms |            328,984 |     7.98 |     8.61 |     8.76 |       8.78 |     8.79 |
|       10000 |   24.3 ms |            411,078 |    13.11 |    17.17 |    17.46 |      17.54 |    17.54 |
|       25000 |   42.9 ms |            582,356 |    23.50 |    30.59 |    31.62 |      31.93 |    31.93 |
|       50000 |   78.4 ms |            638,106 |    39.57 |    55.40 |    57.62 |      57.76 |    57.79 |

📦 [WORKLOAD 2] Real-World 2KB JSON Payload Transformation:
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    5.3 ms |            187,437 |     2.21 |     3.42 |     3.70 |       3.74 |     3.74 |
|        5000 |   12.7 ms |            393,217 |     6.18 |     9.71 |     9.99 |      10.00 |    10.00 |
|       10000 |   28.9 ms |            346,198 |    15.72 |    23.80 |    24.24 |      24.28 |    24.28 |
|       25000 |   65.6 ms |            381,027 |    33.09 |    54.25 |    56.61 |      56.78 |    56.85 |
|       50000 |  130.8 ms |            382,174 |    64.32 |   104.13 |   112.58 |     112.72 |   112.74 |

⚡ [WORKLOAD 3] Micro-Compute Tasks (CPU Pool Scheduling):
| Concurrency | Duration  | Throughput (ops/s) | p50 (ms) | p90 (ms) | p99 (ms) | p99.9 (ms) | Max (ms) |
|------------:|----------:|-------------------:|---------:|---------:|---------:|-----------:|---------:|
|        1000 |    8.9 ms |            112,285 |     5.00 |     7.72 |     8.25 |       8.37 |     8.37 |
|        5000 |   34.9 ms |            143,332 |    19.17 |    29.77 |    32.25 |      32.62 |    32.66 |
|       10000 |   68.0 ms |            147,084 |    32.51 |    57.06 |    64.25 |      65.48 |    65.80 |

📈 Memory Footprint (Post 50,000-Task Burst):
  • Peak RSS Memory        : 197.7 MB
  • Settled Cooldown RSS   : 58.9 MB (Clean GC release)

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
| Yatta     |     121,549 |     1.00x |    21% | 0.92ms | 1.27ms | 1.54ms |
| Raw Bun   |     139,947 |     1.15x |     2% | 0.78ms | 1.09ms | 1.41ms |
| Hono      |     124,467 |     1.02x |    23% | 0.88ms | 1.25ms | 1.56ms |
| Elysia    |     137,798 |     1.13x |    26% | 0.80ms | 1.10ms | 1.44ms |
| Express   |      69,480 |     0.57x |     9% | 1.50ms | 2.36ms | 3.36ms |
| Fastify   |      90,611 |     0.75x |     7% | 1.18ms | 1.83ms | 2.36ms |
| Koa       |      71,019 |     0.58x |     7% | 1.50ms | 2.26ms | 2.71ms |

  Yatta vs Raw Bun gap (15%) is inside run-to-run spread (Yatta 21%, Raw 2%) — dispatch overhead not resolved by this benchmark.

  Note: worst spread is 26%, so differences smaller
  than a framework's own spread are not resolved. Read the spread column.

  Wrote /tmp/bench/comparison.json

=======================================================

```
</details>

---
_Generated by [`benchmark.yml`](.github/workflows/benchmark.yml)._
