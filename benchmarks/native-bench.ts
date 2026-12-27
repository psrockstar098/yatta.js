/**
 * Yatta native spike benchmark — JS twin vs Zig FFI vs Drak helper,
 * same machine, same workload, both numbers printed (won and lost).
 *
 * Run: bun benchmarks/native-bench.ts
 * Optional live BEAT: BEAT_ADDR=127.0.0.1:5555 bun benchmarks/native-bench.ts
 */
import { createHash } from "node:crypto";
import {
  beatPipeline,
  checksum,
  drakChecksum,
  httpsGet,
  jsonCount,
  nativeStatus,
  sha256,
  vectorScores,
} from "../src/native/index";

function bench(name: string, iterations: number, fn: () => void): number {
  fn(); // warm
  const start = performance.now();
  for (let i = 0; i < iterations; i++) fn();
  const ms = performance.now() - start;
  const perSec = Math.round(iterations / (ms / 1000));
  console.log(`${name.padEnd(44)} ${ms.toFixed(1).padStart(9)} ms  ${perSec.toLocaleString()}/s`);
  return ms;
}

const status = nativeStatus();
console.log("native status:", JSON.stringify(status, null, 2));

// --- SHA-256, 64 KiB payload ---
const payload = new Uint8Array(64 * 1024).fill(97);
console.log("\nSHA-256 64KiB x2000");
bench("  JS  node:crypto", 2000, () => createHash("sha256").update(payload).digest());
bench("  Zig FFI sha256()", 2000, () => sha256(payload));

// --- JSON validate+count, ~100 KiB ---
const doc = JSON.stringify({
  users: Array.from({ length: 1000 }, (_, i) => ({
    id: i,
    name: `user-${i}`,
    tags: ["a", "b", "c"],
    active: i % 2 === 0,
    score: i * 1.5,
  })),
});
console.log(`\nJSON count ${(doc.length / 1024).toFixed(0)}KiB x2000 (count=${jsonCount(doc)})`);
bench("  JS  JSON.parse + walk", 2000, () => {
  const parsed = JSON.parse(doc);
  let count = 0;
  const walk = (v: unknown): void => {
    count++;
    if (Array.isArray(v)) v.forEach(walk);
    else if (v !== null && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(parsed);
});
bench("  Zig FFI jsonCount()", 2000, () => jsonCount(doc));

// --- Vector scores: 10k vectors x 384 dim ---
const dim = 384;
const count = 10_000;
const vectors = new Float32Array(dim * count);
for (let i = 0; i < vectors.length; i++) vectors[i] = Math.sin(i) * 0.05;
const query = new Float32Array(dim).fill(0.05);
console.log(`\nVector scores ${count} x ${dim}dim x200`);
bench("  JS  dot loop", 200, () => {
  const out = new Float32Array(count);
  for (let row = 0; row < count; row++) {
    let sum = 0;
    const base = row * dim;
    for (let i = 0; i < dim; i++) sum += query[i]! * vectors[base + i]!;
    out[row] = sum;
  }
});
bench("  Zig FFI vectorScores()", 200, () => vectorScores(query, vectors, dim));

// --- Checksum 1 MiB: JS vs Zig vs Drak helper (process spawn) ---
const big = new Uint8Array(1024 * 1024).fill(98);
console.log("\nChecksum 1MiB");
bench("  JS  FNV loop x200", 200, () => {
  let hash = 14695981039346656037n;
  for (const byte of big) {
    hash ^= BigInt(byte);
    hash = (hash * 1099511628211n) & 0xffffffffffffffffn;
  }
});
bench("  Zig FFI checksum() x200", 200, () => checksum(big));
{
  const start = performance.now();
  const value = await drakChecksum(big);
  console.log(
    `  Drak helper 1MiB x1 (spawn+pipe)        ${(performance.now() - start).toFixed(1)} ms  value=${value}`,
  );
}

// --- BEAT pipeline (live server only when BEAT_ADDR set) ---
if (process.env.BEAT_ADDR) {
  const [host, port] = process.env.BEAT_ADDR.split(":");
  const cmds = Array.from({ length: 1000 }, (_, i) => `SET bench:${i} value-${i}`);
  const start = performance.now();
  const replies = await beatPipeline(host!, Number(port), cmds);
  const ms = performance.now() - start;
  console.log(
    `\nBEAT pipeline 1000 SETs native: ${ms.toFixed(1)} ms, replies=${replies.length}, first=${replies[0]}`,
  );
  const got = await beatPipeline(host!, Number(port), ["GET bench:999", "PING"]);
  console.log("BEAT GET+PING:", got);
}

// --- HTTPS (public, only when YATTA_BENCH_HTTPS=1; VM proxy may block Zig) ---
if (process.env.YATTA_BENCH_HTTPS) {
  const start = performance.now();
  const result = await httpsGet("https://example.com/");
  console.log(
    `\nHTTPS example.com: status=${result.status} bytes=${result.body.length} native=${result.native} ${(performance.now() - start).toFixed(0)} ms`,
  );
}
