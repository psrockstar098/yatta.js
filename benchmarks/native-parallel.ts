/**
 * Parallel scaling: 1 vs 4 Bun workers, old JS vs native Zig.
 * Each worker runs vectorScores (25k x 384) + checksum (1MiB) rounds.
 *   YATTA_NATIVE=off  bun benchmarks/native-parallel.ts
 *   YATTA_NATIVE=auto bun benchmarks/native-parallel.ts
 */
async function run(workers: number, roundsEach: number): Promise<number> {
  const pool = Array.from(
    { length: workers },
    () => new Worker(new URL("./native-parallel-worker.ts", import.meta.url)),
  );
  const start = performance.now();
  await Promise.all(
    pool.map(
      (w) =>
        new Promise<void>((resolve) => {
          w.onmessage = () => resolve();
          w.postMessage(roundsEach);
        }),
    ),
  );
  const ms = performance.now() - start;
  pool.forEach((w) => w.terminate());
  return ms;
}

const mode = process.env.YATTA_NATIVE ?? "auto";
const one = await run(1, 40);
const four = await run(4, 10);
console.log(
  JSON.stringify({
    mode,
    workers1_40rounds_ms: Math.round(one),
    workers4_10roundsEach_ms: Math.round(four),
    parallelSpeedup: Math.round((one / four) * 100) / 100,
    rssMB: Math.round(process.memoryUsage().rss / 1048576),
  }),
);
