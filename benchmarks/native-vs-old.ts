/**
 * Old Yatta (pure JS twins, YATTA_NATIVE=off) vs new native Zig FFI.
 * Same workloads, same process shape, run twice:
 *   YATTA_NATIVE=off  bun benchmarks/native-vs-old.ts
 *   YATTA_NATIVE=auto bun benchmarks/native-vs-old.ts
 * Prints one JSON object: ms per workload + RSS + CPU.
 */
import {
  checksum,
  httpParse,
  jsonCount,
  nativeBatch,
  nativeCache,
  nativeEvents,
  nativeJobs,
  nativeStatus,
  observability,
  reliability,
  routeMatch,
  sha256,
  vectorScores,
} from "../src/native/index";

const results: Record<string, number> = {};
function bench(name: string, iterations: number, fn: (i: number) => void) {
  fn(0);
  const start = performance.now();
  for (let i = 0; i < iterations; i++) fn(i);
  results[name] = Math.round((performance.now() - start) * 10) / 10;
}

const rssStart = process.memoryUsage().rss;
const cpuStart = process.cpuUsage();

// Routing: 100 routes, match the last one (worst case scan)
const routes = Array.from({ length: 100 }, (_, i) => `/api/v1/resource${i}/:id`);
bench("routeMatch_20k", 20_000, () => routeMatch(routes, "/api/v1/resource99/42"));

// Cache: set+get rotating 10k keys
bench("cache_set_get_50k", 50_000, (i) => {
  nativeCache.set(`key:${i % 10_000}`, `value-${i}`, 60_000);
  nativeCache.get(`key:${i % 10_000}`);
});

// Cache scale: 100k distinct keys then read all
bench("cache_scale_100k_set", 100_000, (i) => nativeCache.set(`scale:${i}`, `v${i}`, 60_000));
bench("cache_scale_100k_get", 100_000, (i) => nativeCache.get(`scale:${i}`));

// Jobs: push 20k due, pop 20k
bench("jobs_push_20k", 20_000, (i) => nativeJobs.push(Date.now() - i, `job-${i}`));
bench("jobs_pop_20k", 20_000, () => nativeJobs.popDue());

// Events: emit 20k, poll
bench("events_emit_20k", 20_000, (i) => nativeEvents.emit("bench.topic", `payload-${i}`));
bench("events_poll_100", 100, () => nativeEvents.poll(0));

// Reliability + observability hot paths
bench("rateAllow_100k", 100_000, () => reliability.rateAllow("bench-ip", 1_000_000, 1_000_000));
bench("metric_inc_100k", 100_000, () => observability.inc("bench.requests"));
bench("histogram_100k", 100_000, (i) => observability.observe("bench.latency", i % 100));

// HTTP parse
const head =
  "POST /api/users?page=2 HTTP/1.1\r\nHost: example.com\r\nContent-Type: application/json\r\nContent-Length: 1234\r\nAuthorization: Bearer token\r\n\r\n";
bench("httpParse_50k", 50_000, () => httpParse(head));

// JSON validate+count ~76KiB
const doc = JSON.stringify({
  users: Array.from({ length: 1000 }, (_, i) => ({
    id: i, name: `user-${i}`, tags: ["a", "b", "c"], active: i % 2 === 0, score: i * 1.5,
  })),
});
bench("jsonCount_2k", 2_000, () => jsonCount(doc));

// Vector scores scale: 100k vectors x 384 dim, 20 searches
const dim = 384;
const count = 100_000;
const vectors = new Float32Array(dim * count);
for (let i = 0; i < vectors.length; i++) vectors[i] = Math.sin(i) * 0.05;
const query = new Float32Array(dim).fill(0.05);
bench("vectorScores_100kx384_x20", 20, () => vectorScores(query, vectors, dim));

// Checksum 1MiB
const big = new Uint8Array(1024 * 1024).fill(98);
bench("checksum_1MiB_x200", 200, () => checksum(big));

// SHA-256 64KiB (known: node:crypto hardware path is strong)
const payload = new Uint8Array(64 * 1024).fill(97);
bench("sha256_64KiB_x2k", 2_000, () => sha256(payload));

// Batch APIs: 100 batches x 1000 ops = 100k ops, one FFI call per batch
const batchKeys = Array.from({ length: 1000 }, (_, i) => `key:${i}`);
bench("batch_cache_set_many_100k", 100, () =>
  nativeBatch.cacheSetMany(batchKeys.map((k, i) => [k, `value-${i}`] as [string, string]), 60_000),
);
bench("batch_cache_get_many_100k", 100, () => nativeBatch.cacheGetMany(batchKeys));
bench("batch_metric_inc_many_100k", 100, () =>
  nativeBatch.metricIncMany(Array.from({ length: 1000 }, () => "bench.requests")),
);
bench("batch_job_push_many_20k", 20, () =>
  nativeBatch.jobPushMany(Date.now() + 60_000, Array.from({ length: 1000 }, (_, i) => `job-${i}`)),
);
bench("batch_event_emit_many_20k", 20, () =>
  nativeBatch.eventEmitMany(
    Array.from({ length: 1000 }, (_, i) => ["bench.topic", `payload-${i}`] as [string, string]),
  ),
);

const cpu = process.cpuUsage(cpuStart);
console.log(
  JSON.stringify(
    {
      mode: process.env.YATTA_NATIVE ?? "auto",
      nativeLoaded: nativeStatus().zig.loaded,
      results,
      rssStartMB: Math.round(rssStart / 1048576),
      rssEndMB: Math.round(process.memoryUsage().rss / 1048576),
      cpuUserMs: Math.round(cpu.user / 1000),
      cpuSystemMs: Math.round(cpu.system / 1000),
    },
    null,
    2,
  ),
);
