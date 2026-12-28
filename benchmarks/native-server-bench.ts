// Old Bun.serve vs native Zig server, same handler, same process.
// Measures rps, latency, RSS and CPU at several concurrency levels.
// Run: bun run benchmarks/native-server-bench.ts
import { nativeServe } from "../src/native/server";

const handler = (req: Request) => {
  const url = new URL(req.url);
  if (url.pathname === "/echo") {
    return req.text().then((body) => new Response(body));
  }
  return Response.json({ ok: true, path: url.pathname, n: 42 });
};

async function load(port: number, path: string, total: number, concurrency: number, body?: string) {
  let next = 0;
  let errors = 0;
  const latencies: number[] = [];
  const start = performance.now();
  async function worker() {
    while (true) {
      const i = next++;
      if (i >= total) return;
      const t0 = performance.now();
      try {
        const res = await fetch(`http://127.0.0.1:${port}${path}`, {
          method: body ? "POST" : "GET",
          body,
        });
        await res.text();
        if (!res.ok) errors++;
      } catch {
        errors++;
      }
      latencies.push(performance.now() - t0);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  const elapsed = (performance.now() - start) / 1000;
  latencies.sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)] ?? 0;
  const p99 = latencies[Math.floor(latencies.length * 0.99)] ?? 0;
  return { rps: Math.round(total / elapsed), p50: +p50.toFixed(2), p99: +p99.toFixed(2), errors };
}

async function benchLane(label: string, native: "auto" | "off", fast = false) {
  const server = nativeServe({
    port: 0,
    hostname: "127.0.0.1",
    native,
    fetch: handler,
    ...(fast
      ? { fastRoutes: { "GET /hello": { json: { ok: true, path: "/hello", n: 42 } } } }
      : {}),
  } as any);
  console.log(`\n== ${label} (native=${server.native}) ==`);
  const cpu0 = process.cpuUsage();
  const rss0 = process.memoryUsage().rss;
  for (const concurrency of [1, 10, 100, 500]) {
    const total = concurrency === 1 ? 2000 : 20000;
    const r = await load(server.port, "/hello", total, concurrency);
    console.log(`GET json  c=${concurrency} n=${total}: ${r.rps} rps, p50 ${r.p50}ms, p99 ${r.p99}ms, errors ${r.errors}`);
  }
  const echo = await load(server.port, "/echo", 10000, 100, "x".repeat(1024));
  console.log(`POST echo 1KB c=100 n=10000: ${echo.rps} rps, p50 ${echo.p50}ms, p99 ${echo.p99}ms, errors ${echo.errors}`);
  const cpu = process.cpuUsage(cpu0);
  const rss = process.memoryUsage().rss;
  console.log(
    `CPU user+sys ${((cpu.user + cpu.system) / 1e6).toFixed(2)}s, RSS ${Math.round(rss0 / 1048576)}MB -> ${Math.round(rss / 1048576)}MB, stats: ${server.stats()}`,
  );
  await server.stop(true);
}

await benchLane("old Bun.serve", "off");
await benchLane("native Zig server (JS handler lane)", "auto");
await benchLane("native Zig fast route (no JS per request)", "auto", true);
process.exit(0);
