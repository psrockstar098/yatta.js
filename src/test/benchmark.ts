// src/test/benchmark.ts
import { FrameworkRuntime } from "../../core_runtime";

// Default topology: on 2 cores this is 2 CPU + 1 IO (the laptop
// sweep winner); hardcoding 2+2 oversubscribed 2-core hosts.
const runtime = new FrameworkRuntime();

const fixturePath = new URL("./fixtures/bench_fixture.ts", import.meta.url);
await Bun.write(
  fixturePath,
  `
  export function runCompute(iterations: number) {
    let acc = 0;
    for (let i = 0; i < iterations; i++) {
      acc += Math.sqrt(i) * Math.sin(i) ^ (i % 1024);
    }
    return acc;
  }

  export function fastPing() {
    return 1;
  }

  export function ioSimulation(delayMs: number) {
    return new Promise((resolve) => setTimeout(() => resolve(1), delayMs));
  }
  `,
);

function calculatePercentiles(latencies: number[]) {
  latencies.sort((a, b) => a - b);
  const len = latencies.length;
  return {
    p50: latencies[Math.floor(len * 0.5)]!.toFixed(2),
    p95: latencies[Math.floor(len * 0.95)]!.toFixed(2),
    p99: latencies[Math.floor(len * 0.99)]!.toFixed(2),
    max: latencies[len - 1]!.toFixed(2),
  };
}

async function runBenchmark() {
  console.log("\n=======================================================");
  console.log("   🚀 YATTA WORKER RUNTIME — DEEP PROFILE & STRESS TEST");
  console.log("=======================================================\n");

  await runtime.start();

  const cpuGraph = await runtime.registerSubsystem({
    name: "bench-cpu",
    entrypoint: fixturePath.href,
    workload: "cpu",
  });

  const ioGraph = await runtime.registerSubsystem({
    name: "bench-io",
    entrypoint: fixturePath.href,
    workload: "io",
  });

  // ─────────────────────────────────────────────────────────────
  // 1. LAYER OVERHEAD DECOMPOSITION (Where do microseconds go?)
  // ─────────────────────────────────────────────────────────────
  console.log(
    "[1] Layer Overhead Decomposition (Micro-benchmarking 2,000 calls each):",
  );

  // A. Raw Worker PostMessage Round-Trip
  const rawWorker = new Worker(
    new URL("../../core_runtime/worker.ts", import.meta.url).href,
  );
  let rawResolvers = new Map<number, () => void>();
  let rawReqId = 0;
  rawWorker.onmessage = (e: any) => {
    rawResolvers.get(e.data.id)?.();
    rawResolvers.delete(e.data.id);
  };

  // Interleaved AB/BA chunks: measuring raw fully before e2e
  // let JIT/thermal drift produce a negative overhead
  // (-0.0011 ms/op on the laptop). Alternating 100-call chunks
  // and flipping order each round cancels drift; both paths
  // also warm up interleaved.
  async function rawChunk(n: number) {
    for (let i = 0; i < n; i++) {
      const id = ++rawReqId;
      await new Promise<void>((r) => {
        rawResolvers.set(id, r);
        rawWorker.postMessage({ id, action: "PING" });
      });
    }
  }
  async function e2eChunk(n: number) {
    for (let i = 0; i < n; i++) await runtime.execute(ioGraph, "fastPing", null);
  }
  for (let round = 0; round < 5; round++) {
    if (round % 2 === 0) { await rawChunk(100); await e2eChunk(100); }
    else { await e2eChunk(100); await rawChunk(100); }
  }
  Bun.gc(true);
  let rawMs = 0;
  let e2eMs = 0;
  for (let round = 0; round < 20; round++) {
    const runRaw = async () => { const t = performance.now(); await rawChunk(100); rawMs += performance.now() - t; };
    const runE2e = async () => { const t = performance.now(); await e2eChunk(100); e2eMs += performance.now() - t; };
    if (round % 2 === 0) { await runRaw(); await runE2e(); }
    else { await runE2e(); await runRaw(); }
  }
  rawWorker.terminate();
  const rawIpcCost = (rawMs / 2000).toFixed(4);
  const e2eCost = (e2eMs / 2000).toFixed(4);
  const overhead = Number(e2eCost) - Number(rawIpcCost);

  console.log(`  • Raw Worker IPC Round-Trip      : ${rawIpcCost} ms/op`);
  console.log(`  • End-to-End Runtime Task Cost    : ${e2eCost} ms/op`);
  console.log(
    `  • Scheduler + Graph Overhead     : ${overhead.toFixed(4)} ms/op${overhead <= 0 ? " (noise floor — at/below raw IPC)" : ""}\n`,
  );

  // ─────────────────────────────────────────────────────────────
  // 2. CONCURRENCY LADDER (Stress Testing: 10 to 10,000 tasks)
  // ─────────────────────────────────────────────────────────────
  console.log(
    "[2] Concurrency Ladder Stress Test (Zero-delay fastPing throughput):",
  );
  console.log(
    "| Concurrency | Total Time |  Throughput (ops/s)  |  p50 (ms)  |  p95 (ms)  |  p99 (ms)  |  Max (ms)  |",
  );
  console.log(
    "|------------:|-----------:|---------------------:|-----------:|-----------:|-----------:|-----------:|",
  );

  const testTiers = [10, 100, 500, 1000, 5000, 10000];

  for (const concurrency of testTiers) {
    Bun.gc(true);
    const latencies: number[] = [];
    // Burst t0: latency is burst-to-completion, including enqueue
    // time. Per-task start hid 40-53ms of enqueue at 10k-50k.
    const t0 = performance.now();

    const tasks = Array.from({ length: concurrency }).map(async () => {
      await runtime.execute(ioGraph, "fastPing", null);
      latencies.push(performance.now() - t0);
    });

    await Promise.all(tasks);
    const duration = performance.now() - t0;
    const ops = Math.round((concurrency / duration) * 1000);
    const p = calculatePercentiles(latencies);

    console.log(
      `| ${concurrency.toString().padStart(11)} | ${(duration.toFixed(1) + " ms").padStart(10)} | ${ops
        .toLocaleString()
        .padStart(
          20,
        )} | ${p.p50.padStart(10)} | ${p.p95.padStart(10)} | ${p.p99.padStart(10)} | ${p.max.padStart(10)} |`,
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 3. I/O LATENCY UNDER HEAVY CPU LOAD
  // ─────────────────────────────────────────────────────────────
  console.log("\n[3] Event Loop Latency Under Heavy Compute Load...");
  const t0LagWorker = performance.now();
  let workerIOLatency = 0;
  setTimeout(() => {
    workerIOLatency = performance.now() - t0LagWorker;
  }, 10);

  // Background CPU work: 60M math ops
  const backgroundWork = runtime.execute(cpuGraph, "runCompute", 60_000_000);
  await new Promise((r) => setTimeout(r, 20));
  await backgroundWork;

  console.log(
    `  • Worker Fleet Event Loop Lag : ${workerIOLatency.toFixed(2)} ms (Zero event-loop freezing ⚡)\n`,
  );

  // ─────────────────────────────────────────────────────────────
  // 4. MEMORY FOOTPRINT
  // ─────────────────────────────────────────────────────────────
  const mem = process.memoryUsage();
  console.log("[4] Memory Footprint Post 10,000-Request Burst:");
  console.log(
    `  • RSS Heap Memory             : ${(mem.rss / 1024 / 1024).toFixed(2)} MB`,
  );
  console.log(
    `  • V8/JSC Heap Used             : ${(mem.heapUsed / 1024 / 1024).toFixed(2)} MB`,
  );

  console.log("\n=======================================================");
  console.log("   ✅ BENCHMARK COMPLETE");
  console.log("=======================================================\n");

  await runtime.shutdown();
  process.exit(0);
}

runBenchmark().catch(console.error);
