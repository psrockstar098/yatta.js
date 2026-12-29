// External-client benchmark: server and load client are separate
// processes, so neither steals the other's event loop (the in-process
// bench understates the native lane: its poll-wait blocks the client).
// Run: bun run benchmarks/native-server-external.ts
import { connect } from "node:net";
import { nativeServe } from "../src/native/server";

const mode = process.argv[2];

if (mode === "server") {
  const lane = process.argv[3]; // bun | native | fast | pointer
  const server = nativeServe({
    port: 0,
    hostname: "127.0.0.1",
    native: lane === "bun" ? "off" : "auto",
    ...(lane.startsWith("workers")
      ? {
          handlerWorkers: Number(lane.slice("workers".length)) || 2,
          handlerModule: new URL("./native-handler.ts", import.meta.url).pathname,
        }
      : {}),
    workers: Number(process.env.WORKERS ?? 32),
    ...(lane === "pointer" ? { pointerDispatch: true } : {}),
    ...(lane === "fast"
      ? {
          fastRoutes: {
            "GET /hello": { json: { ok: true, path: "/hello", n: 42 } },
            "POST /echo": { echo: true },
          },
        }
      : lane === "template"
        ? {
            fastRoutes: {
              "GET /hello": {
                template: '{"ok":true,"path":"{{json:path}}","n":42}',
              },
              "POST /echo": { echo: true },
            },
          }
        : lane === "cache"
          ? {
              fastRoutes: {
                "GET /hello": { cache: { ttlMs: 600_000 } },
                "POST /echo": { echo: true },
              },
            }
          : lane === "shape"
            ? {
                fastRoutes: {
                  "GET /hello": {
                    jsonShape: { ok: true, path: "{{path}}", n: 42 },
                    validate: { query: { q: { type: "string", max: 64 } } },
                  },
                  "POST /echo": { echo: true },
                },
              }
            : lane === "auto"
              ? { autoFastRoutes: { after: 2, ttlMs: 600_000 }, fastRoutes: { "POST /echo": { echo: true } } }
              : {}),
    fetch(req: Request) {
      const url = new URL(req.url);
      if (url.pathname === "/echo") return req.text().then((b) => new Response(b));
      return Response.json({ ok: true, path: url.pathname, n: 42 });
    },
  } as any);
  console.log(`PORT ${server.port} native=${server.native}`);
} else if (mode === "client") {
  const port = Number(process.argv[3]);
  const path = process.argv[4] ?? "/hello";
  const total = Number(process.argv[5] ?? 20000);
  const concurrency = Number(process.argv[6] ?? 100);
  const body = process.argv[7] ? "x".repeat(Number(process.argv[7])) : "";
  const req =
    `${body ? "POST" : "GET"} ${path} HTTP/1.1\r\nhost: 127.0.0.1\r\n` +
    (body ? `content-length: ${body.length}\r\n` : "") +
    `connection: keep-alive\r\n\r\n${body}`;
  let done = 0;
  let errors = 0;
  const lat: number[] = [];
  const start = performance.now();
  await Promise.all(
    Array.from({ length: concurrency }, () =>
      (async () => {
        const sock = connect(port, "127.0.0.1");
        sock.setNoDelay(true);
        let buf = Buffer.alloc(0);
        let need = -1;
        let t0 = 0;
        const depth = Number(process.env.PIPELINE ?? 1);
        let inflight = 0;
        await new Promise<void>((resolve) => {
          const send = () => {
            while (inflight < depth && done < total) {
              done++;
              inflight++;
              t0 = performance.now();
              sock.write(req);
            }
            if (done >= total && inflight === 0) {
              sock.end();
              resolve();
            }
          };
          sock.on("connect", send);
          sock.on("data", (chunk: Buffer) => {
            buf = Buffer.concat([buf, chunk]);
            while (true) {
              if (need < 0) {
                const headEnd = buf.indexOf("\r\n\r\n");
                if (headEnd < 0) break;
                const head = buf.subarray(0, headEnd).toString();
                if (!head.startsWith("HTTP/1.1 200")) errors++;
                const m = /content-length: (\d+)/i.exec(head);
                need = headEnd + 4 + (m ? Number(m[1]) : 0);
              }
              if (buf.length < need) break;
              buf = buf.subarray(need);
              need = -1;
              lat.push(performance.now() - t0);
              inflight--;
              send();
              if (buf.length === 0) break;
            }
          });
          sock.on("error", () => {
            errors++;
            resolve();
          });
        });
      })(),
    ),
  );
  const elapsed = (performance.now() - start) / 1000;
  lat.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      rps: Math.round(lat.length / elapsed),
      p50: +(lat[Math.floor(lat.length * 0.5)] ?? 0).toFixed(2),
      p99: +(lat[Math.floor(lat.length * 0.99)] ?? 0).toFixed(2),
      errors,
      n: lat.length,
    }),
  );
  process.exit(0);
} else {
  for (const lane of ["bun", "native", "fast"]) {
    const srv = Bun.spawn(["bun", "run", import.meta.path, "server", lane], {
      stdout: "pipe",
      stderr: "inherit",
    });
    const reader = srv.stdout.getReader();
    let text = "";
    while (!text.includes("\n")) {
      const { value } = await reader.read();
      text += new TextDecoder().decode(value);
    }
    const port = Number(/PORT (\d+)/.exec(text)?.[1]);
    console.log(`\n== ${lane} (port ${port}) ==`);
    const cpuFile = `/proc/${srv.pid}/stat`;
    const readCpu = async () => {
      const parts = (await Bun.file(cpuFile).text()).split(" ");
      return (Number(parts[13]) + Number(parts[14])) / 100; // seconds
    };
    const readRss = async () =>
      Math.round(Number(/VmRSS:\s+(\d+)/.exec(await Bun.file(`/proc/${srv.pid}/status`).text())?.[1] ?? 0) / 1024);
    const cpu0 = await readCpu().catch(() => 0);
    for (const [label, path, total, conc, body] of [
      ["GET json c=1", "/hello", 2000, 1, 0],
      ["GET json c=10", "/hello", 20000, 10, 0],
      ["GET json c=100", "/hello", 20000, 100, 0],
      ["GET json c=500", "/hello", 20000, 500, 0],
      ["POST echo 1KB c=100", "/echo", 10000, 100, 1024],
    ] as const) {
      const client = Bun.spawnSync([
        "bun", "run", import.meta.path, "client", String(port), path,
        String(total), String(conc), String(body),
      ]);
      console.log(`${label} n=${total}: ${client.stdout.toString().trim()}`);
    }
    console.log(
      `server CPU ${((await readCpu().catch(() => 0)) - cpu0).toFixed(2)}s, RSS ${await readRss().catch(() => -1)}MB`,
    );
    srv.kill();
  }
  process.exit(0);
}
