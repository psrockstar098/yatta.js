// Big-number native bench (Dominic's rule: 20k+ or it doesn't count).
// Server runs as a child process; load comes from this process.
// Levels: 100,000 requests at c=1000, 100,000 at c=2000, POST echo
// 1KB x50,000 at c=500, and 3,000 idle keep-alive connections held
// then served one request each. (This VM caps every process at
// 4096 fds; the $12 box allows 65535, so connection counts here are
// a floor, not the ceiling.)
// Run: bun run benchmarks/native-big.ts [lane...]
import { connect, type Socket } from "node:net";
import { readFileSync } from "node:fs";

const REQ =
  "GET /hello HTTP/1.1\r\nhost: 127.0.0.1\r\nconnection: keep-alive\r\n\r\n";
const ECHO_BODY = "x".repeat(1024);
const ECHO_REQ =
  `POST /echo HTTP/1.1\r\nhost: 127.0.0.1\r\ncontent-length: 1024\r\n` +
  `connection: keep-alive\r\n\r\n${ECHO_BODY}`;

function serverStats(pid: number): { cpuMs: number; rssMb: number } {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8").split(" ");
    const cpuMs = (Number(stat[13]) + Number(stat[14])) * 10; // 100Hz ticks
    const status = readFileSync(`/proc/${pid}/status`, "utf8");
    const rssKb = Number(status.match(/VmRSS:\s+(\d+)/)?.[1] ?? 0);
    return { cpuMs, rssMb: rssKb / 1024 };
  } catch {
    return { cpuMs: 0, rssMb: 0 };
  }
}

async function startServer(lane: string): Promise<{ port: number; pid: number; kill: () => void }> {
  const proc = Bun.spawn(
    ["bun", "run", "benchmarks/native-server-external.ts", "server", lane],
    { stdout: "pipe", stderr: "inherit" },
  );
  const reader = proc.stdout.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (!buf.includes("\n")) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value);
  }
  const port = Number(buf.match(/PORT (\d+)/)?.[1]);
  if (!port) throw new Error(`server ${lane} failed: ${buf}`);
  return { port, pid: proc.pid, kill: () => proc.kill() };
}

/** One keep-alive connection doing sequential requests until quota. */
function worker(port: number, req: string, quota: () => boolean, lat: number[]): Promise<number> {
  return new Promise((resolve) => {
    const sock: Socket = connect(port, "127.0.0.1");
    sock.setNoDelay(true);
    let buf = Buffer.alloc(0);
    let need = -1;
    let errors = 0;
    let t0 = 0;
    const send = () => {
      if (!quota()) {
        sock.end();
        resolve(errors);
        return;
      }
      t0 = performance.now();
      sock.write(req);
    };
    sock.on("connect", send);
    sock.on("data", (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      for (;;) {
        if (need < 0) {
          const headEnd = buf.indexOf("\r\n\r\n");
          if (headEnd < 0) return;
          const head = buf.subarray(0, headEnd).toString();
          if (!head.includes(" 200")) errors++;
          const m = head.match(/content-length: (\d+)/i);
          need = headEnd + 4 + (m ? Number(m[1]) : 0);
        }
        if (buf.length < need) return;
        buf = buf.subarray(need);
        need = -1;
        lat.push(performance.now() - t0);
        send();
        if (buf.length === 0) return;
      }
    });
    sock.on("error", () => {
      errors++;
      resolve(errors);
    });
  });
}

async function load(port: number, req: string, total: number, concurrency: number) {
  let issued = 0;
  const lat: number[] = [];
  const start = performance.now();
  const results = await Promise.all(
    Array.from({ length: concurrency }, () =>
      worker(port, req, () => issued++ < total, lat),
    ),
  );
  const secs = (performance.now() - start) / 1000;
  lat.sort((a, b) => a - b);
  const pct = (q: number) => lat[Math.min(lat.length - 1, Math.floor(lat.length * q))] ?? 0;
  return {
    rps: Math.round(total / secs),
    secs: +secs.toFixed(2),
    p50: +pct(0.5).toFixed(2),
    p95: +pct(0.95).toFixed(2),
    p99: +pct(0.99).toFixed(2),
    errors: results.reduce((a, b) => a + b, 0),
    served: lat.length,
  };
}

async function idleHold(port: number, conns: number) {
  const socks: Socket[] = [];
  const start = performance.now();
  await Promise.all(
    Array.from({ length: conns }, () =>
      new Promise<void>((resolve) => {
        const s = connect(port, "127.0.0.1", () => resolve());
        s.on("error", () => resolve());
        socks.push(s);
      }),
    ),
  );
  const openSecs = (performance.now() - start) / 1000;
  await Bun.sleep(2000); // hold idle
  let served = 0;
  let errors = 0;
  const t0 = performance.now();
  await Promise.all(
    socks.map(
      (s) =>
        new Promise<void>((resolve) => {
          let buf = Buffer.alloc(0);
          s.on("data", (c) => {
            buf = Buffer.concat([buf, c]);
            if (buf.includes("\r\n\r\n")) {
              if (buf.toString().includes(" 200")) served++;
              else errors++;
              s.end();
              resolve();
            }
          });
          s.on("error", () => {
            errors++;
            resolve();
          });
          s.write(REQ);
        }),
    ),
  );
  return {
    conns,
    openSecs: +openSecs.toFixed(2),
    served,
    errors,
    serveSecs: +((performance.now() - t0) / 1000).toFixed(2),
  };
}

const lanes = process.argv.slice(2).length ? process.argv.slice(2) : ["fast", "native", "bun"];
for (const lane of lanes) {
  const srv = await startServer(lane);
  const before = serverStats(srv.pid);
  const c1000 = await load(srv.port, REQ, 100_000, 1000);
  const c2000 = await load(srv.port, REQ, 100_000, 2000);
  const echo = await load(srv.port, ECHO_REQ, 50_000, 500);
  const idle = await idleHold(srv.port, 3000);
  const after = serverStats(srv.pid);
  console.log(
    JSON.stringify({
      lane,
      c1000_100k: c1000,
      c2000_100k: c2000,
      echo1kb_c500_50k: echo,
      idle3000: idle,
      serverCpuMs: after.cpuMs - before.cpuMs,
      serverRssMb: +after.rssMb.toFixed(1),
    }),
  );
  srv.kill();
  await Bun.sleep(300);
}
